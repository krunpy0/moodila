package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"moodshare/internal/middleware"
	"moodshare/internal/repository"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestFriendInvitesRouterRegistrationAndSecurity(t *testing.T) {
	gin.SetMode(gin.TestMode)
	jwtSecret := "01234567890123456789012345678901"
	h := FriendInvites{
		Invites: repository.FriendInvites{Pool: nil, TokenSecret: jwtSecret},
	}

	router := gin.New()
	authorized := router.Group("/", middleware.Auth(jwtSecret), middleware.CSRF())
	authorized.GET("/friends/invites", h.List)
	authorized.POST("/friends/invites", h.Create)
	authorized.POST("/friends/invites/:id/copy", h.Copy)
	authorized.DELETE("/friends/invites/:id", h.Revoke)
	authorized.POST("/friends/invites/inspect", h.Inspect)
	authorized.POST("/friends/invites/use", h.Use)

	// 1. Unauthenticated requests must be rejected with 401
	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/friends/invites", ""},
		{http.MethodPost, "/friends/invites", ""},
		{http.MethodPost, "/friends/invites/550e8400-e29b-41d4-a716-446655440000/copy", ""},
		{http.MethodDelete, "/friends/invites/550e8400-e29b-41d4-a716-446655440000", ""},
		{http.MethodPost, "/friends/invites/inspect", `{"token":"abc"}`},
		{http.MethodPost, "/friends/invites/use", `{"token":"abc"}`},
	} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s without auth: expected 401, got %d", tc.method, tc.path, w.Code)
		}
	}

	accessTok := jwt.NewWithClaims(jwt.SigningMethodHS256, middleware.CustomClaims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "550e8400-e29b-41d4-a716-446655440000",
			Issuer:    "moodshare",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Minute)),
		},
		TokenType: "access",
		CSRF:      "csrf-secret-xyz",
	})
	signedAccess, err := accessTok.SignedString([]byte(jwtSecret))
	if err != nil {
		t.Fatal(err)
	}

	// 2. Authenticated POST/DELETE without CSRF must be rejected with 403
	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodPost, "/friends/invites", ""},
		{http.MethodPost, "/friends/invites/550e8400-e29b-41d4-a716-446655440000/copy", ""},
		{http.MethodDelete, "/friends/invites/550e8400-e29b-41d4-a716-446655440000", ""},
		{http.MethodPost, "/friends/invites/inspect", `{"token":"abc"}`},
		{http.MethodPost, "/friends/invites/use", `{"token":"abc"}`},
	} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(&http.Cookie{Name: "access_token", Value: signedAccess})
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("%s %s without CSRF: expected 403, got %d", tc.method, tc.path, w.Code)
		}
	}

	// 3. Authenticated with CSRF hits handler (503 since pool is nil) and sets no-store Cache-Control
	req := httptest.NewRequest(http.MethodPost, "/friends/invites", nil)
	req.AddCookie(&http.Cookie{Name: "access_token", Value: signedAccess})
	req.Header.Set("X-CSRF-Token", "csrf-secret-xyz")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 with nil pool, got %d", w.Code)
	}
	if cc := w.Header().Get("Cache-Control"); !strings.Contains(cc, "no-store") {
		t.Fatalf("expected no-store Cache-Control, got %q", cc)
	}
}

func TestFriendInvitesValidation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := FriendInvites{
		Invites: repository.FriendInvites{Pool: &pgxpool.Pool{}, TokenSecret: "secret-key-for-tests-1234567890"},
	}

	t.Run("Copy rejects invalid UUID", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "not-a-uuid"}}
		c.Set("userID", "550e8400-e29b-41d4-a716-446655440000")
		h.Copy(c)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("Revoke rejects invalid UUID", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "not-a-uuid"}}
		c.Set("userID", "550e8400-e29b-41d4-a716-446655440000")
		h.Revoke(c)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("Inspect rejects empty token", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Set("userID", "550e8400-e29b-41d4-a716-446655440000")
		c.Request = httptest.NewRequest(http.MethodPost, "/friends/invites/inspect", bytes.NewBufferString(`{"token":"  "}`))
		c.Request.Header.Set("Content-Type", "application/json")
		h.Inspect(c)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("Use rejects empty token or oversized idempotency key", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Set("userID", "550e8400-e29b-41d4-a716-446655440000")
		c.Request = httptest.NewRequest(http.MethodPost, "/friends/invites/use", bytes.NewBufferString(`{"token":""}`))
		c.Request.Header.Set("Content-Type", "application/json")
		h.Use(c)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for empty token, got %d", w.Code)
		}

		payload, _ := json.Marshal(map[string]string{
			"token":           "validFormatToken123456",
			"idempotency_key": strings.Repeat("k", 200),
		})
		w2 := httptest.NewRecorder()
		c2, _ := gin.CreateTestContext(w2)
		c2.Set("userID", "550e8400-e29b-41d4-a716-446655440000")
		c2.Request = httptest.NewRequest(http.MethodPost, "/friends/invites/use", bytes.NewReader(payload))
		c2.Request.Header.Set("Content-Type", "application/json")
		h.Use(c2)
		if w2.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for oversized idempotency_key, got %d", w2.Code)
		}
	})
}
