package handlers

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"moodshare/internal/repository"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestModeration_Validation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Moderation{}

	t.Run("Block invalid UUID", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "not-a-uuid"}}
		c.Request = httptest.NewRequest("POST", "/users/not-a-uuid/block", nil)
		c.Set("userID", "00000000-0000-0000-0000-000000000001")

		h.Block(c)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for invalid UUID, got %d", w.Code)
		}
	})

	t.Run("Block self rejected", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "00000000-0000-0000-0000-000000000001"}}
		c.Request = httptest.NewRequest("POST", "/users/00000000-0000-0000-0000-000000000001/block", nil)
		c.Set("userID", "00000000-0000-0000-0000-000000000001")

		h.Block(c)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for blocking self, got %d", w.Code)
		}
	})

	t.Run("Report invalid JSON or missing reason", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		body := bytes.NewBufferString(`{"reported_user_id":"00000000-0000-0000-0000-000000000002","entity_type":"user","reason":""}`)
		c.Request = httptest.NewRequest("POST", "/reports", body)
		c.Request.Header.Set("Content-Type", "application/json")
		c.Set("userID", "00000000-0000-0000-0000-000000000001")

		h.Report(c)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for empty reason, got %d", w.Code)
		}
	})
}

func TestModeration_Unblock(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("ErrBlockNotFound sentinel matches with errors.Is", func(t *testing.T) {
		wrapped := fmt.Errorf("unblock failed: %w", repository.ErrBlockNotFound)
		if !errors.Is(wrapped, repository.ErrBlockNotFound) {
			t.Fatal("expected errors.Is to match repository.ErrBlockNotFound")
		}
	})

	t.Run("nil pool returns 503", func(t *testing.T) {
		h := Moderation{}
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "00000000-0000-0000-0000-000000000002"}}
		c.Request = httptest.NewRequest(http.MethodDelete, "/users/00000000-0000-0000-0000-000000000002/block", nil)
		c.Set("userID", "00000000-0000-0000-0000-000000000001")

		h.Unblock(c)

		if w.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503 for nil pool, got %d", w.Code)
		}
	})

	t.Run("invalid UUID returns 400", func(t *testing.T) {
		pool, err := pgxpool.New(context.Background(), "postgres://user:pass@127.0.0.1:1/moodila")
		if err != nil {
			t.Fatalf("pgxpool.New: %v", err)
		}
		defer pool.Close()

		h := Moderation{Blocks: repository.Blocks{Pool: pool}}
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "not-a-uuid"}}
		c.Request = httptest.NewRequest(http.MethodDelete, "/users/not-a-uuid/block", nil)
		c.Set("userID", "00000000-0000-0000-0000-000000000001")

		h.Unblock(c)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for invalid UUID, got %d", w.Code)
		}
	})

	t.Run("DB error returns 500", func(t *testing.T) {
		pool, err := pgxpool.New(context.Background(), "postgres://user:pass@127.0.0.1:1/moodila")
		if err != nil {
			t.Fatalf("pgxpool.New: %v", err)
		}
		pool.Close()

		h := Moderation{Blocks: repository.Blocks{Pool: pool}}
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = []gin.Param{{Key: "id", Value: "00000000-0000-0000-0000-000000000002"}}
		c.Request = httptest.NewRequest(http.MethodDelete, "/users/00000000-0000-0000-0000-000000000002/block", nil)
		c.Set("userID", "00000000-0000-0000-0000-000000000001")

		h.Unblock(c)

		if w.Code != http.StatusInternalServerError {
			t.Fatalf("expected 500 for DB error, got %d", w.Code)
		}
	})
}
