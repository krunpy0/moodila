package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"moodshare/internal/repository"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestAdminMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("missing userID returns 401", func(t *testing.T) {
		r := gin.New()
		r.GET("/admin/test", Admin(repository.Users{}), func(c *gin.Context) {
			c.Status(http.StatusOK)
		})

		req := httptest.NewRequest(http.MethodGet, "/admin/test", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401, got %d", w.Code)
		}
	})

	t.Run("nil pool returns 503", func(t *testing.T) {
		r := gin.New()
		r.Use(func(c *gin.Context) {
			c.Set("userID", "00000000-0000-0000-0000-000000000001")
			c.Next()
		})
		r.GET("/admin/test", Admin(repository.Users{}), func(c *gin.Context) {
			c.Status(http.StatusOK)
		})

		req := httptest.NewRequest(http.MethodGet, "/admin/test", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503, got %d", w.Code)
		}
	})

	t.Run("DB error returns 500 instead of 403", func(t *testing.T) {
		pool, err := pgxpool.New(context.Background(), "postgres://user:pass@127.0.0.1:1/moodila")
		if err != nil {
			t.Fatalf("pgxpool.New: %v", err)
		}
		// Closing the pool makes ByID immediately fail with a non-ErrNoRows DB error.
		pool.Close()

		r := gin.New()
		r.Use(func(c *gin.Context) {
			c.Set("userID", "00000000-0000-0000-0000-000000000001")
			c.Next()
		})
		r.GET("/admin/test", Admin(repository.Users{Pool: pool}), func(c *gin.Context) {
			c.Status(http.StatusOK)
		})

		req := httptest.NewRequest(http.MethodGet, "/admin/test", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusInternalServerError {
			t.Fatalf("expected 500 on DB error, got %d (body: %s)", w.Code, w.Body.String())
		}
	})
}
