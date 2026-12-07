package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"moodshare/internal/repository"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestFeedLikeUnavailable(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Feed{Feed: repository.Feed{Pool: nil}}

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request, _ = http.NewRequest(http.MethodPost, "/feed/123/like", nil)

	h.Like(c)

	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected status 503, got %d", w.Code)
	}
}

func TestFeedLikeInvalidUUID(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Feed{Feed: repository.Feed{Pool: &pgxpool.Pool{}}}

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Params = gin.Params{{Key: "entry_id", Value: "invalid-uuid"}}
	c.Request, _ = http.NewRequest(http.MethodPost, "/feed/invalid-uuid/like", strings.NewReader(`{"reaction":"❤️"}`))
	c.Request.Header.Set("Content-Type", "application/json")

	h.Like(c)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected status 400 for invalid UUID, got %d", w.Code)
	}
}

func TestFeedGetReactionsInvalidUUID(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Feed{Feed: repository.Feed{Pool: &pgxpool.Pool{}}}

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Params = gin.Params{{Key: "entry_id", Value: "not-a-uuid"}}
	c.Request, _ = http.NewRequest(http.MethodGet, "/feed/not-a-uuid/reactions", nil)

	h.GetReactions(c)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected status 400 for invalid UUID, got %d", w.Code)
	}
}

func TestFeedDeleteCommentUnavailable(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Feed{Feed: repository.Feed{Pool: nil}}

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request, _ = http.NewRequest(http.MethodDelete, "/feed/comments/123", nil)

	h.DeleteComment(c)

	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected status 503, got %d", w.Code)
	}
}

func TestFeedDeleteCommentInvalidUUID(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Feed{Feed: repository.Feed{Pool: &pgxpool.Pool{}}}

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Params = gin.Params{{Key: "comment_id", Value: "invalid-uuid"}}
	c.Request, _ = http.NewRequest(http.MethodDelete, "/feed/comments/invalid-uuid", nil)

	h.DeleteComment(c)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected status 400 for invalid UUID, got %d", w.Code)
	}
}

func TestFeedLikeReactionTooLong(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Feed{Feed: repository.Feed{Pool: &pgxpool.Pool{}}}

	for _, reaction := range []string{
		strings.Repeat("a", 17),
		strings.Repeat("❤", 17),
		strings.Repeat("🔥", 17),
	} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Params = gin.Params{{Key: "entry_id", Value: "11111111-1111-1111-1111-111111111111"}}
		c.Request, _ = http.NewRequest(http.MethodPost, "/feed/11111111-1111-1111-1111-111111111111/like", strings.NewReader(`{"reaction":"`+reaction+`"}`))
		c.Request.Header.Set("Content-Type", "application/json")

		h.Like(c)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("reaction %q: expected status 400, got %d (body: %s)", reaction, w.Code, w.Body.String())
		}
	}
}

