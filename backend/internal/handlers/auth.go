package handlers

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/mail"
	"net/url"
	"regexp"
	"strings"
	"time"

	"moodshare/internal/config"
	"moodshare/internal/mailer"
	"moodshare/internal/middleware"
	"moodshare/internal/models"
	"moodshare/internal/repository"
	"moodshare/internal/storage"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"golang.org/x/crypto/bcrypt"
)

var usernamePattern = regexp.MustCompile(`^[a-z0-9_.-]{2,32}$`)

type Auth struct {
	Users             repository.Users
	Entries           repository.Entries
	PasswordReset     repository.PasswordReset
	AccountDeletion   repository.AccountDeletion
	EmailVerification repository.EmailVerification
	Storage           storage.S3
	Mailer            mailer.Mailer
	Config            config.Config
	JWTSecret         string
}

type verifyEmailInput struct {
	Token string `json:"token"`
}

type credentials struct {
	Email       string `json:"email"`
	Password    string `json:"password"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
}

type forgotPasswordInput struct {
	Email string `json:"email"`
}

type resetPasswordInput struct {
	Token       string `json:"token"`
	NewPassword string `json:"new_password"`
}

type changePasswordInput struct {
	OldPassword string `json:"old_password"`
	NewPassword string `json:"new_password"`
}

type deleteAccountRequestInput struct {
	Password string `json:"password"`
}

type deleteAccountConfirmInput struct {
	Token string `json:"token"`
}

func (h Auth) Register(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	var input credentials
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	input.Username = strings.ToLower(strings.TrimSpace(input.Username))
	input.DisplayName = strings.TrimSpace(input.DisplayName)
	if input.DisplayName == "" {
		input.DisplayName = input.Username
	}
	if err := validateRegistration(input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(input.Password), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("[ERROR] Auth.Register hash: %v", err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not secure password"})
		return
	}
	user, err := h.Users.Create(c.Request.Context(), input.Email, input.Username, input.DisplayName, string(hash))
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			c.JSON(http.StatusConflict, gin.H{"error": "email or username already exists"})
			return
		}
		log.Printf("[ERROR] Auth.Register create (email=%s, username=%s): %v", input.Email, input.Username, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create account"})
		return
	}

	go func(u models.User) {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		h.sendVerificationEmail(ctx, u)
	}(user)

	h.respondWithCookies(c, http.StatusCreated, user.ID, user)
}


func (h Auth) Login(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	var input credentials
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	if input.Email == "" || input.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "email and password are required"})
		return
	}

	user, err := h.Users.ByEmail(c.Request.Context(), input.Email)
	if err != nil || user.PasswordHash == nil ||
		bcrypt.CompareHashAndPassword([]byte(*user.PasswordHash), []byte(input.Password)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid email or password"})
		return
	}
	h.respondWithCookies(c, http.StatusOK, user.ID, user)
}

func (h Auth) Session(c *gin.Context) {
	csrfToken := c.GetString("csrfToken")
	if csrfToken != "" {
		c.Header("X-CSRF-Token", csrfToken)
	}
	now := ParseRequestTime(c, h.Config.AppEnv == "development")
	activeThemes := GetActiveSeasonalThemeIDs(now)
	c.JSON(http.StatusOK, gin.H{
		"user_id":                c.GetString("userID"),
		"csrf_token":             csrfToken,
		"halloween_enabled":      IsHalloweenSeasonAvailable(now),
		"active_seasonal_themes": activeThemes,
	})
}

func (h Auth) Refresh(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	cookieToken, err := c.Cookie("refresh_token")
	if err != nil || strings.TrimSpace(cookieToken) == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "missing refresh token"})
		return
	}

	claims := &CustomClaims{}
	token, err := jwt.ParseWithClaims(strings.TrimSpace(cookieToken), claims, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, jwt.ErrSignatureInvalid
		}
		return []byte(h.JWTSecret), nil
	}, jwt.WithIssuer("moodshare"))

	if err != nil || !token.Valid || claims.Subject == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired refresh token"})
		return
	}

	if claims.TokenType != "refresh" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token type"})
		return
	}

	user, err := h.Users.ByID(c.Request.Context(), claims.Subject)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			h.clearAuthCookies(c)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "session invalidated or user not found"})
			return
		}
		log.Printf("[ERROR] Auth.Refresh ByID (user=%s): %v", claims.Subject, err)
		_ = c.Error(err)
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}
	if claims.TokenVersion > 0 && claims.TokenVersion != user.TokenVersion {
		h.clearAuthCookies(c)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "session invalidated or user not found"})
		return
	}

	csrfToken, err := h.setAuthCookies(c, claims.Subject, user.TokenVersion)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not rotate tokens"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    "refreshed",
		"csrf_token": csrfToken,
	})
}

func (h Auth) Logout(c *gin.Context) {
	accessCookie, _ := c.Cookie("access_token")
	refreshCookie, _ := c.Cookie("refresh_token")
	hasAuthCookie := strings.TrimSpace(accessCookie) != "" || strings.TrimSpace(refreshCookie) != ""

	if hasAuthCookie && !h.isLogoutCSRFValid(c, accessCookie) {
		c.JSON(http.StatusForbidden, gin.H{"error": "invalid or missing CSRF token"})
		return
	}

	if userID := h.getUserIDFromContextOrCookies(c); userID != "" {
		if err := h.Users.InvalidateTokens(c.Request.Context(), userID); err != nil {
			log.Printf("[WARN] Auth.Logout failed to invalidate tokens for %s: %v", userID, err)
		}
	}
	h.clearAuthCookies(c)
	c.JSON(http.StatusOK, gin.H{"message": "logged out successfully"})
}

func (h Auth) isLogoutCSRFValid(c *gin.Context, accessCookie string) bool {
	if c.GetHeader("Sec-Fetch-Site") == "same-origin" {
		return true
	}

	headerCSRF := strings.TrimSpace(c.GetHeader("X-CSRF-Token"))
	if headerCSRF == "" {
		return false
	}

	if csrfCookie, err := c.Cookie("csrf_token"); err == nil && strings.TrimSpace(csrfCookie) != "" {
		if subtle.ConstantTimeCompare([]byte(headerCSRF), []byte(strings.TrimSpace(csrfCookie))) == 1 {
			return true
		}
	}

	if strings.TrimSpace(accessCookie) != "" {
		claims := &CustomClaims{}
		token, err := jwt.ParseWithClaims(strings.TrimSpace(accessCookie), claims, func(token *jwt.Token) (any, error) {
			if token.Method != jwt.SigningMethodHS256 {
				return nil, jwt.ErrSignatureInvalid
			}
			return []byte(h.JWTSecret), nil
		}, jwt.WithIssuer("moodshare"))
		if (err == nil || errors.Is(err, jwt.ErrTokenExpired)) && token != nil && claims.CSRF != "" {
			if subtle.ConstantTimeCompare([]byte(headerCSRF), []byte(claims.CSRF)) == 1 {
				return true
			}
		}
	}

	return false
}

type CustomClaims = middleware.CustomClaims

func (h Auth) getUserIDFromContextOrCookies(c *gin.Context) string {
	if uid := c.GetString("userID"); uid != "" {
		return uid
	}
	for _, cookieName := range []string{"refresh_token", "access_token"} {
		if cookieToken, err := c.Cookie(cookieName); err == nil && strings.TrimSpace(cookieToken) != "" {
			claims := &CustomClaims{}
			token, err := jwt.ParseWithClaims(strings.TrimSpace(cookieToken), claims, func(token *jwt.Token) (any, error) {
				if token.Method != jwt.SigningMethodHS256 {
					return nil, jwt.ErrSignatureInvalid
				}
				return []byte(h.JWTSecret), nil
			}, jwt.WithIssuer("moodshare"))
			if (err == nil || errors.Is(err, jwt.ErrTokenExpired)) && token != nil && claims.Subject != "" {
				return claims.Subject
			}
		}
	}
	return ""
}

func (h Auth) respondWithCookies(c *gin.Context, status int, userID string, user any) {
	tokenVersion := 1
	if u, ok := user.(models.User); ok && u.TokenVersion > 0 {
		tokenVersion = u.TokenVersion
	} else if uPtr, ok := user.(*models.User); ok && uPtr != nil && uPtr.TokenVersion > 0 {
		tokenVersion = uPtr.TokenVersion
	}
	csrfToken, err := h.setAuthCookies(c, userID, tokenVersion)
	if err != nil {
		log.Printf("[ERROR] Auth.respondWithCookies (user=%s): %v", userID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not set auth cookies"})
		return
	}


	c.JSON(status, gin.H{
		"user":       user,
		"csrf_token": csrfToken,
	})
}

func generateRandomHex(bytesLen int) (string, error) {
	b := make([]byte, bytesLen)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func getCookieSameSiteMode(configured string, secure bool) http.SameSite {
	switch strings.ToLower(strings.TrimSpace(configured)) {
	case "none":
		if !secure {
			return http.SameSiteLaxMode
		}
		return http.SameSiteNoneMode
	case "strict":
		return http.SameSiteStrictMode
	default:
		return http.SameSiteLaxMode
	}
}

func (h Auth) getCookieSecure(c *gin.Context) bool {
	if c.Request.TLS != nil || strings.EqualFold(c.GetHeader("X-Forwarded-Proto"), "https") || (h.Config.TLSCert != "" && h.Config.TLSKey != "") {
		return true
	}
	return h.Config.CookieSecure
}

func (h Auth) setAuthCookies(c *gin.Context, userID string, tokenVersion int) (string, error) {
	csrfToken, err := generateRandomHex(16)
	if err != nil {
		return "", err
	}

	now := time.Now()
	accessClaims := CustomClaims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    "moodshare",
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(15 * time.Minute)),
		},
		TokenType:    "access",
		CSRF:         csrfToken,
		TokenVersion: tokenVersion,
	}

	accessToken := jwt.NewWithClaims(jwt.SigningMethodHS256, accessClaims)
	signedAccess, err := accessToken.SignedString([]byte(h.JWTSecret))
	if err != nil {
		return "", err
	}

	refreshClaims := CustomClaims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    "moodshare",
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(30 * 24 * time.Hour)),
		},
		TokenType:    "refresh",
		TokenVersion: tokenVersion,
	}

	refreshToken := jwt.NewWithClaims(jwt.SigningMethodHS256, refreshClaims)
	signedRefresh, err := refreshToken.SignedString([]byte(h.JWTSecret))
	if err != nil {
		return "", err
	}

	secure := h.getCookieSecure(c)
	sameSite := getCookieSameSiteMode(h.Config.CookieSameSite, secure)
	domain := h.Config.CookieDomain

	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "access_token",
		Value:    signedAccess,
		Path:     "/",
		Domain:   domain,
		Expires:  now.Add(15 * time.Minute),
		MaxAge:   15 * 60,
		Secure:   secure,
		HttpOnly: true,
		SameSite: sameSite,
	})

	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "refresh_token",
		Value:    signedRefresh,
		Path:     "/",
		Domain:   domain,
		Expires:  now.Add(30 * 24 * time.Hour),
		MaxAge:   30 * 24 * 3600,
		Secure:   secure,
		HttpOnly: true,
		SameSite: sameSite,
	})

	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "csrf_token",
		Value:    csrfToken,
		Path:     "/",
		Domain:   domain,
		Expires:  now.Add(30 * 24 * time.Hour),
		MaxAge:   30 * 24 * 3600,
		Secure:   secure,
		HttpOnly: false,
		SameSite: sameSite,
	})

	c.Header("X-CSRF-Token", csrfToken)
	return csrfToken, nil
}

func (h Auth) clearAuthCookies(c *gin.Context) {
	past := time.Unix(0, 0)
	secure := h.getCookieSecure(c)
	sameSite := getCookieSameSiteMode(h.Config.CookieSameSite, secure)
	cookieNames := []string{"access_token", "refresh_token", "csrf_token"}
	domains := []string{h.Config.CookieDomain}
	if h.Config.CookieDomain != "" {
		domains = append(domains, "")
	}

	for _, name := range cookieNames {
		for _, dom := range domains {
			http.SetCookie(c.Writer, &http.Cookie{
				Name:     name,
				Value:    "",
				Path:     "/",
				Domain:   dom,
				Expires:  past,
				MaxAge:   -1,
				Secure:   secure,
				HttpOnly: name != "csrf_token",
				SameSite: sameSite,
			})
		}
	}
}

func validateRegistration(input credentials) error {
	address, err := mail.ParseAddress(input.Email)
	if err != nil || address.Address != input.Email {
		return errors.New("valid email is required")
	}
	if !usernamePattern.MatchString(input.Username) {
		return errors.New("username must be 2-32 letters, numbers, underscores, hyphens, or dots")
	}
	if len(input.DisplayName) > 60 {
		return errors.New("display name must be 60 characters or fewer")
	}
	if len(input.Password) < 8 || len(input.Password) > 72 {
		return errors.New("password must be 8-72 characters")
	}
	return nil
}

const neutralResetMessage = "If that email address is in our system, we have sent a password reset link."

func (h Auth) ForgotPassword(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	var input forgotPasswordInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(input.Email))
	if email == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "email is required"})
		return
	}

	// Always return 200 with identical neutral message to protect against user enumeration
	defer func() {
		if !c.IsAborted() {
			c.JSON(http.StatusOK, gin.H{"message": neutralResetMessage})
		}
	}()

	user, err := h.Users.ByExactEmail(c.Request.Context(), email)
	if err != nil {
		// User not found or DB error — keep neutral response
		return
	}

	// Generate 32 crypto-random bytes
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		log.Printf("error generating random reset token: %v", err)
		return
	}
	rawToken := base64.RawURLEncoding.EncodeToString(tokenBytes)

	// SHA-256 hash of raw token
	sum := sha256.Sum256([]byte(rawToken))
	tokenHash := hex.EncodeToString(sum[:])

	ttl := h.Config.ResetTokenTTLMinutes
	if ttl <= 0 {
		ttl = 30
	}
	expiresAt := time.Now().Add(time.Duration(ttl) * time.Minute)

	// Save token in DB (atomically invalidating prior tokens for user)
	_, err = h.PasswordReset.Create(c.Request.Context(), user.ID, tokenHash, expiresAt)
	if err != nil {
		log.Printf("error saving password reset token: %v", err)
		return
	}

	baseURL := h.Config.AppBaseURL
	if baseURL == "" {
		baseURL = "http://localhost:5173"
	}
	resetURL := fmt.Sprintf("%s/reset-password?token=%s", baseURL, rawToken)

	// Send email via mailer
	if err := h.Mailer.SendPasswordResetEmail(user.Email, resetURL, ttl); err != nil {
		log.Printf("error sending password reset email: %v", err)
	}
}

func (h Auth) ResetPassword(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	var input resetPasswordInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}

	token := strings.TrimSpace(input.Token)
	newPassword := input.NewPassword

	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "token is required"})
		return
	}
	if len(newPassword) < 8 || len(newPassword) > 72 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "password must be 8-72 characters"})
		return
	}

	sum := sha256.Sum256([]byte(token))
	tokenHash := hex.EncodeToString(sum[:])

	err := h.PasswordReset.ResetPassword(c.Request.Context(), tokenHash, newPassword)
	if err != nil {
		if errors.Is(err, repository.ErrInvalidOrExpiredToken) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid or expired password reset token"})
			return
		}
		log.Printf("[ERROR] Auth.ResetPassword: %v", err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not reset password"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Password changed successfully"})
}

func (h Auth) ChangePassword(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	userID := c.GetString("userID")
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	var input changePasswordInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}

	if len(input.NewPassword) < 8 || len(input.NewPassword) > 72 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "password must be 8-72 characters"})
		return
	}

	user, err := h.Users.ByID(c.Request.Context(), userID)
	if err != nil || user.PasswordHash == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user session invalid or user not found"})
		return
	}

	if bcrypt.CompareHashAndPassword([]byte(*user.PasswordHash), []byte(input.OldPassword)) != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Current password is incorrect"})
		return
	}

	if input.OldPassword == input.NewPassword {
		c.JSON(http.StatusBadRequest, gin.H{"error": "New password must be different from current password"})
		return
	}

	err = h.Users.SetPassword(c.Request.Context(), userID, input.NewPassword)
	if err != nil {
		log.Printf("[ERROR] Auth.ChangePassword (user=%s): %v", userID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not change password"})
		return
	}

	csrfToken, err := h.setAuthCookies(c, userID, user.TokenVersion+1)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"message": "Password changed successfully"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    "Password changed successfully",
		"csrf_token": csrfToken,
	})
}

func (h Auth) DeleteAccountRequest(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	userID := c.GetString("userID")
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	var input deleteAccountRequestInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}

	if input.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password is required to request deletion"})
		return
	}

	user, err := h.Users.ByID(c.Request.Context(), userID)
	if err != nil || user.PasswordHash == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user session invalid or user not found"})
		return
	}

	if bcrypt.CompareHashAndPassword([]byte(*user.PasswordHash), []byte(input.Password)) != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Incorrect password"})
		return
	}

	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		log.Printf("[ERROR] generating random delete token: %v", err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not generate deletion token"})
		return
	}
	rawToken := base64.RawURLEncoding.EncodeToString(tokenBytes)

	sum := sha256.Sum256([]byte(rawToken))
	tokenHash := hex.EncodeToString(sum[:])

	ttl := h.Config.AccountDeleteTokenTTLMinutes
	if ttl <= 0 {
		ttl = 30
	}
	expiresAt := time.Now().Add(time.Duration(ttl) * time.Minute)

	_, err = h.AccountDeletion.Create(c.Request.Context(), user.ID, tokenHash, expiresAt)
	if err != nil {
		log.Printf("[ERROR] saving account deletion token (user=%s): %v", user.ID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not process deletion request"})
		return
	}

	baseURL := h.Config.AppBaseURL
	if baseURL == "" {
		baseURL = "http://localhost:5173"
	}
	deleteURL := fmt.Sprintf("%s/account/confirm-delete?token=%s", baseURL, rawToken)

	if err := h.Mailer.SendAccountDeletionEmail(user.Email, deleteURL, ttl); err != nil {
		log.Printf("error sending account deletion email: %v", err)
	}

	c.JSON(http.StatusOK, gin.H{"message": "Deletion confirmation email sent. Please check your inbox."})
}

func (h Auth) DeleteAccountConfirm(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	var input deleteAccountConfirmInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}

	token := strings.TrimSpace(input.Token)
	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "token is required"})
		return
	}

	sum := sha256.Sum256([]byte(token))
	tokenHash := hex.EncodeToString(sum[:])

	tok, err := h.AccountDeletion.GetValidByHash(c.Request.Context(), tokenHash)
	if err != nil {
		if errors.Is(err, repository.ErrInvalidOrExpiredDeleteToken) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid or expired account deletion token"})
			return
		}
		log.Printf("[ERROR] Auth.DeleteAccountConfirm GetValidByHash: %v", err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not verify token"})
		return
	}

	user, err := h.Users.ByID(c.Request.Context(), tok.UserID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "user not found"})
		return
	}

	mediaURLs, err := h.Users.DeleteAccountWithMedia(c.Request.Context(), tok.UserID)
	if err != nil {
		log.Printf("[ERROR] deleting account %s: %v", tok.UserID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete account"})
		return
	}

	h.Entries.InvalidateUserCache(tok.UserID)
	for _, rawURL := range mediaURLs {
		if key, err := h.Storage.ExtractObjectKey(rawURL, tok.UserID); err == nil {
			if err := h.Storage.Delete(c.Request.Context(), key); err != nil {
				log.Printf("[WARN] Auth.DeleteAccountConfirm failed to delete object %q: %v", key, err)
			}
		}
	}

	_ = h.Mailer.SendAccountDeletedConfirmationEmail(user.Email)
	h.clearAuthCookies(c)

	c.JSON(http.StatusOK, gin.H{"message": "Account deleted successfully"})
}

func (h Auth) sendVerificationEmail(ctx context.Context, user models.User) {
	if h.EmailVerification.Pool == nil {
		return
	}

	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		log.Printf("[ERROR] generating random email verification token: %v", err)
		return
	}
	rawToken := base64.RawURLEncoding.EncodeToString(tokenBytes)

	sum := sha256.Sum256([]byte(rawToken))
	tokenHash := hex.EncodeToString(sum[:])

	expiresAt := time.Now().Add(24 * time.Hour)
	_, err := h.EmailVerification.Create(ctx, user.ID, tokenHash, expiresAt)
	if err != nil {
		log.Printf("[ERROR] saving email verification token: %v", err)
		return
	}

	baseURL := h.Config.AppBaseURL
	if baseURL == "" {
		baseURL = h.Config.CORSOrigin
	}
	if baseURL == "" {
		baseURL = "http://localhost:5173"
	}
	verifyURL := strings.TrimRight(baseURL, "/") + "/verify-email?token=" + url.QueryEscape(rawToken)

	if err := h.Mailer.SendEmailVerificationEmail(user.Email, verifyURL, 24); err != nil {
		log.Printf("[ERROR] sending email verification email to %s: %v", user.Email, err)
	}
}

func (h Auth) VerifyEmail(c *gin.Context) {
	if h.EmailVerification.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	var input verifyEmailInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}

	token := strings.TrimSpace(input.Token)
	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "token is required"})
		return
	}

	sum := sha256.Sum256([]byte(token))
	tokenHash := hex.EncodeToString(sum[:])

	userID, err := h.EmailVerification.Verify(c.Request.Context(), tokenHash)
	if err != nil {
		if errors.Is(err, repository.ErrInvalidOrExpiredVerificationToken) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid or expired verification token"})
			return
		}
		log.Printf("[ERROR] Auth.VerifyEmail: %v", err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not verify email"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "email verified successfully",
		"user_id": userID,
	})
}

func (h Auth) ResendVerification(c *gin.Context) {
	if h.Users.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	userID := c.GetString("userID")
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	user, err := h.Users.ByID(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	if user.IsVerified {
		c.JSON(http.StatusBadRequest, gin.H{"error": "email is already verified"})
		return
	}

	h.sendVerificationEmail(c.Request.Context(), user)
	c.JSON(http.StatusOK, gin.H{"message": "verification email sent"})
}


