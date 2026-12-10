package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"moodshare/internal/repository"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestValidateRegistration(t *testing.T) {
	valid := credentials{
		Email:       "user@example.com",
		Password:    "password",
		Username:    "mood_user",
		DisplayName: "Mood User",
	}
	if err := validateRegistration(valid); err != nil {
		t.Fatalf("valid registration rejected: %v", err)
	}

	validUsernames := []string{
		"mood_user",
		"user-123",
		"user.name",
		"ab",
		"user_with_dots.and-hyphens_99",
	}
	for _, u := range validUsernames {
		v := valid
		v.Username = u
		if err := validateRegistration(v); err != nil {
			t.Errorf("expected username %q to be valid, got: %v", u, err)
		}
	}

	invalidUsernames := []string{
		"a",
		"user@name",
		"user!name",
		"user space",
	}
	for _, u := range invalidUsernames {
		inv := valid
		inv.Username = u
		if err := validateRegistration(inv); err == nil {
			t.Errorf("expected username %q to be invalid, but it passed", u)
		}
	}

	invalid := valid
	invalid.Password = "short"
	if err := validateRegistration(invalid); err == nil {
		t.Fatal("short password accepted")
	}
}

func TestAuth_GetUserIDFromContextOrCookies(t *testing.T) {
	gin.SetMode(gin.TestMode)
	secret := "test-jwt-secret-12345"
	h := Auth{JWTSecret: secret}

	t.Run("From Gin context", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("POST", "/auth/logout", nil)
		c.Set("userID", "user-ctx-1")

		uid := h.getUserIDFromContextOrCookies(c)
		if uid != "user-ctx-1" {
			t.Errorf("expected user-ctx-1, got %q", uid)
		}
	})

	t.Run("From refresh_token cookie", func(t *testing.T) {
		claims := CustomClaims{
			RegisteredClaims: jwt.RegisteredClaims{
				Subject:   "user-from-refresh",
				Issuer:    "moodshare",
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			},
			TokenType: "refresh",
		}
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
		signed, _ := tok.SignedString([]byte(secret))

		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		req := httptest.NewRequest("POST", "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: signed})
		c.Request = req

		uid := h.getUserIDFromContextOrCookies(c)
		if uid != "user-from-refresh" {
			t.Errorf("expected user-from-refresh, got %q", uid)
		}
	})

	t.Run("From expired access_token cookie", func(t *testing.T) {
		claims := CustomClaims{
			RegisteredClaims: jwt.RegisteredClaims{
				Subject:   "user-expired",
				Issuer:    "moodshare",
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(-1 * time.Hour)), // expired
			},
			TokenType: "access",
		}
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
		signed, _ := tok.SignedString([]byte(secret))

		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		req := httptest.NewRequest("POST", "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "access_token", Value: signed})
		c.Request = req

		uid := h.getUserIDFromContextOrCookies(c)
		if uid != "user-expired" {
			t.Errorf("expected user-expired, got %q", uid)
		}
	})

	t.Run("No cookies or context", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("POST", "/auth/logout", nil)

		uid := h.getUserIDFromContextOrCookies(c)
		if uid != "" {
			t.Errorf("expected empty string, got %q", uid)
		}
	})
}

func TestAuth_LogoutHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	secret := "test-secret"
	h := Auth{JWTSecret: secret}
	r := gin.New()
	r.POST("/auth/logout", h.Logout)

	signToken := func(claims CustomClaims) string {
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
		signed, err := tok.SignedString([]byte(secret))
		if err != nil {
			t.Fatalf("sign token: %v", err)
		}
		return signed
	}

	refreshCookieVal := signToken(CustomClaims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "user-1",
			Issuer:    "moodshare",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
		},
		TokenType: "refresh",
	})

	t.Run("no auth cookies allows idempotent logout", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d", w.Code)
		}
	})

	t.Run("cross-site logout with auth cookie and no CSRF returns 403 without clearing cookies", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: refreshCookieVal})
		req.Header.Set("Sec-Fetch-Site", "cross-site")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden, got %d", w.Code)
		}
		if len(w.Result().Cookies()) != 0 {
			t.Fatalf("expected no Set-Cookie headers on rejected logout, got %d", len(w.Result().Cookies()))
		}
	})

	t.Run("logout with mismatched X-CSRF-Token returns 403", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: refreshCookieVal})
		req.AddCookie(&http.Cookie{Name: "csrf_token", Value: "expected-csrf"})
		req.Header.Set("X-CSRF-Token", "wrong-csrf")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden, got %d", w.Code)
		}
	})

	t.Run("logout with valid X-CSRF-Token matching csrf_token cookie succeeds", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: refreshCookieVal})
		req.AddCookie(&http.Cookie{Name: "csrf_token", Value: "valid-csrf-token"})
		req.Header.Set("X-CSRF-Token", "valid-csrf-token")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d", w.Code)
		}
		if len(w.Result().Cookies()) == 0 {
			t.Fatal("expected auth cookies to be cleared")
		}
	})

	t.Run("logout with valid X-CSRF-Token matching expired access_token claim succeeds", func(t *testing.T) {
		expiredAccess := signToken(CustomClaims{
			RegisteredClaims: jwt.RegisteredClaims{
				Subject:   "user-1",
				Issuer:    "moodshare",
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(-1 * time.Hour)),
			},
			TokenType: "access",
			CSRF:      "claim-csrf-token",
		})

		req := httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "access_token", Value: expiredAccess})
		req.Header.Set("X-CSRF-Token", "claim-csrf-token")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d", w.Code)
		}
	})

	t.Run("logout with Sec-Fetch-Site same-origin succeeds", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: refreshCookieVal})
		req.Header.Set("Sec-Fetch-Site", "same-origin")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d", w.Code)
		}
		cookies := w.Result().Cookies()
		if len(cookies) != 3 {
			t.Fatalf("expected exactly 3 cleared auth cookies, got %d", len(cookies))
		}
		for _, ck := range cookies {
			if ck.MaxAge >= 0 {
				t.Errorf("expected cookie %q to be expired, got MaxAge=%d", ck.Name, ck.MaxAge)
			}
		}
	})
}

func TestAuth_Refresh(t *testing.T) {
	gin.SetMode(gin.TestMode)
	secret := "test-refresh-secret"

	signRefresh := func(subject string) string {
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, CustomClaims{
			RegisteredClaims: jwt.RegisteredClaims{
				Subject:   subject,
				Issuer:    "moodshare",
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			},
			TokenType:    "refresh",
			TokenVersion: 1,
		})
		signed, err := tok.SignedString([]byte(secret))
		if err != nil {
			t.Fatalf("sign refresh token: %v", err)
		}
		return signed
	}

	t.Run("nil pool returns 503 without clearing cookies", func(t *testing.T) {
		h := Auth{JWTSecret: secret}
		r := gin.New()
		r.POST("/auth/refresh", h.Refresh)

		req := httptest.NewRequest(http.MethodPost, "/auth/refresh", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: signRefresh("user-1")})
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503 Service Unavailable, got %d", w.Code)
		}
		if len(w.Result().Cookies()) != 0 {
			t.Fatalf("expected no Set-Cookie headers on nil pool, got %d", len(w.Result().Cookies()))
		}
	})

	t.Run("transient DB error returns 503 without clearing cookies", func(t *testing.T) {
		pool, err := pgxpool.New(context.Background(), "postgres://user:pass@127.0.0.1:1/moodila")
		if err != nil {
			t.Fatalf("pgxpool.New: %v", err)
		}
		pool.Close()

		h := Auth{
			Users:     repository.Users{Pool: pool},
			JWTSecret: secret,
		}
		r := gin.New()
		r.POST("/auth/refresh", h.Refresh)

		req := httptest.NewRequest(http.MethodPost, "/auth/refresh", nil)
		req.AddCookie(&http.Cookie{Name: "refresh_token", Value: signRefresh("user-1")})
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503 Service Unavailable on transient DB error, got %d", w.Code)
		}
		if len(w.Result().Cookies()) != 0 {
			t.Fatalf("expected no Set-Cookie headers on transient DB error, got %d", len(w.Result().Cookies()))
		}
	})
}
