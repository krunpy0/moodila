package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"moodshare/internal/middleware"
	"moodshare/internal/models"
	"moodshare/internal/repository"
	"moodshare/internal/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestWrappedCalendar(t *testing.T) {
	t.Setenv("WRAPPED_OVERRIDE", "")
	router := gin.New()
	router.GET("/app/features", AppFeatures{AllowWrappedMockDate: true}.Get)
	router.GET("/stats/wrapped", func(c *gin.Context) {
		c.Set("userID", "test-user")
		Wrapped{AllowMockDate: true}.Get(c)
	})
	call := func(path, date, zone string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("X-Mock-Date", date)
		req.Header.Set("X-Time-Zone", zone)
		router.ServeHTTP(w, req)
		return w
	}
	for _, tt := range []struct {
		date, zone string
		promo      bool
		year       int
	}{
		{"2025-12-31", "Asia/Yekaterinburg", false, 0},
		{"2026-12-01", "Asia/Yekaterinburg", false, 0},
		{"2026-12-10T02:59:59Z", "Asia/Yekaterinburg", false, 0},
		{"2026-12-10T02:59:59Z", "America/Los_Angeles", false, 0},
		{"2026-12-10T03:00:00Z", "Asia/Yekaterinburg", true, 2026},
		{"2026-12-10T03:00:00Z", "America/Los_Angeles", true, 2026},
		{"2027-01-15", "Asia/Yekaterinburg", true, 2026},
		{"2027-01-16", "Asia/Yekaterinburg", false, 2026},
		{"2027-11-30T19:00:00Z", "Asia/Yekaterinburg", true, 2027},
	} {
		w := call("/app/features", tt.date, tt.zone)
		var features FeaturesResponse
		if err := json.Unmarshal(w.Body.Bytes(), &features); err != nil {
			t.Fatal(err)
		}
		if got := features.Wrapped; got != (WrappedFeature{Enabled: tt.year != 0, PromoActive: tt.promo, ActiveYear: tt.year}) {
			t.Errorf("%s (%s): %+v", tt.date, tt.zone, got)
		}
	}
	if w := call("/stats/wrapped?year=2026", "2026-12-10T02:59:59Z", "Europe/Moscow"); w.Code != http.StatusNotFound {
		t.Errorf("before launch: got %d, want 404", w.Code)
	}
	if w := call("/stats/wrapped?year=2026", "2026-12-10T03:00:00Z", "Europe/Moscow"); w.Code != http.StatusServiceUnavailable {
		t.Errorf("at launch: got %d, want 503 from the missing test database", w.Code)
	}
	for _, tt := range []struct {
		query, zone string
		status      int
	}{
		{"year=oops", "", 400}, {"year=2024", "", 400}, {"year=2025", "", 400}, {"year=2028", "", 400},
		{"year=2026&compare_year=2024", "", 400}, {"year=2026&compare_year=2025", "", 400},
		{"year=2026&compare_year=2026", "", 400}, {"year=2026", "unknown", 400},
		{"year=2027", "", 404}, {"year=2026", "", 503}, {"", "", 503},
	} {
		w := call("/stats/wrapped?"+tt.query, "2027-01-03", tt.zone)
		if w.Code != tt.status || w.Header().Get("Cache-Control") != "private, no-store" {
			t.Errorf("%s: got %d, %s", tt.query, w.Code, w.Body)
		}
	}
	t.Setenv("WRAPPED_OVERRIDE", "true")
	if w := call("/stats/wrapped", "2025-12-31", ""); w.Code != http.StatusNotFound {
		t.Fatalf("force enable before first supported year: %d", w.Code)
	}
	if w := call("/stats/wrapped", "2026-07-01", ""); w.Code != http.StatusServiceUnavailable {
		t.Fatalf("force enable first year: %d", w.Code)
	}
	if w := call("/stats/wrapped?year=2027", "2027-07-01", ""); w.Code != 503 {
		t.Fatalf("force enable: %d", w.Code)
	}
	t.Setenv("WRAPPED_OVERRIDE", "false")
	if w := call("/stats/wrapped?year=2026", "2027-01-03", ""); w.Code != 404 {
		t.Fatalf("force disable: %d", w.Code)
	}
}

func TestWrappedIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	t.Setenv("WRAPPED_OVERRIDE", "")
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	counter := &queryCounter{}
	cfg.ConnConfig.Tracer = counter
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	newUser := func(label string) string {
		t.Helper()
		name := fmt.Sprintf("wrapped_%s_%d", label, time.Now().UnixNano())
		var id string
		if err := pool.QueryRow(ctx, "INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id", name+"@test.invalid", name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	owner, friend, blocked, former, deleted, blockedByOwner := newUser("owner"), newUser("friend"), newUser("blocked"), newUser("former"), newUser("deleted"), newUser("blocked_by_owner")
	defer pool.Exec(context.Background(), "DELETE FROM users WHERE id = ANY($1::uuid[])", []string{owner, friend, blocked, former, deleted, blockedByOwner})
	exec(`
		INSERT INTO entries (user_id, date, mood, tags, text, created_at, is_hidden, photo_url, audio_url, audio_duration, support_preference)
		SELECT $1, d,
			CASE WHEN d = '2028-01-02' THEN 2 ELSE 4 END,
			CASE WHEN d = '2028-02-28' THEN ARRAY['Calm','calm'] ELSE ARRAY['Calm','calm','Suicidal'] END,
			E'  two\twords  ', '2028-03-01 18:30Z', d = '2028-01-01',
			CASE WHEN d = '2028-01-01' THEN $1::uuid::text || '/photo.jpg'
			     WHEN d = '2028-02-28' THEN $1::uuid::text || '/bright.jpg' END,
			CASE WHEN d = '2028-01-01' THEN $1::uuid::text || '/voice.ogg' END,
			CASE WHEN d = '2028-01-01' THEN 72 END,
			CASE WHEN d = '2028-01-02' THEN 'listen' ELSE '' END
		FROM (SELECT '2028-01-01'::date + n AS d FROM generate_series(0,11) n
			UNION ALL SELECT unnest(ARRAY['2028-02-28','2028-02-29','2028-03-01']::date[])) dates;
		INSERT INTO entries (user_id, date, mood, tags) VALUES
			($1, '2024-05-01', 1, ARRAY['Before launch']), ($1, '2025-05-01', 1, ARRAY['Before launch']),
			($1, '2027-05-01', 2, ARRAY['Rest']),
			($1, '2029-01-01', 1, ARRAY['Other year']),
			($2, '2028-01-01', 1, ARRAY['Another user']),
			($2, '2028-01-02', 3, ARRAY['Hidden by default']);
		INSERT INTO entries (user_id, date, mood, tags)
			SELECT $1, '2026-07-01'::date + n, 3, ARRAY['Music'] FROM generate_series(0, 14) n;
		UPDATE users SET avatar_url = '/avatars/avatar1.jpg' WHERE id = $2;
		UPDATE users SET deleted_at = now() WHERE id = $5;
		INSERT INTO friendships (requester_id, addressee_id, status, updated_at) VALUES
			($1, $2, 'accepted', '2027-12-31 20:00Z'), ($3, $1, 'accepted', '2028-01-01 00:00Z'),
			($1, $5, 'accepted', '2028-01-01 00:00Z'), ($1, $6, 'accepted', '2028-01-01 00:00Z');
		INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($3, $1), ($1, $6);
		INSERT INTO user_friend_visibility (user_id, friend_id, hide_by_default) VALUES ($2, $1, true);
		INSERT INTO entry_friend_visibility (entry_id, friend_id, is_hidden)
			SELECT id, $1, false FROM entries WHERE user_id = $2 AND date = '2028-01-01';
		INSERT INTO likes (entry_id, user_id, reaction, created_at)
			SELECT e.id, who, '❤️', '2028-01-01 01:00Z'
			FROM entries e CROSS JOIN unnest(ARRAY[$1,$2,$3,$4,$5,$6]::uuid[]) AS who
			WHERE e.user_id = $1 AND e.date = '2028-01-02';
		INSERT INTO likes (entry_id, user_id, reaction, created_at)
			SELECT e.id, $1, '👏', '2028-12-31 18:59:59Z' FROM entries e WHERE e.user_id = $2;
		INSERT INTO likes (entry_id, user_id, reaction, created_at)
			SELECT e.id, $1, '🔥', '2028-12-31 19:00Z' FROM entries e WHERE e.user_id = $2;
		INSERT INTO comments (entry_id, user_id, text, created_at)
			SELECT e.id, $2, 'support', '2028-01-02 12:00Z'
			FROM entries e WHERE e.user_id = $1 AND e.date = '2028-01-02';
	`, owner, friend, blocked, former, deleted, blockedByOwner)

	const secret = "wrapped-test"
	router := gin.New()
	router.POST("/test-session", func(c *gin.Context) {
		if _, err := (Auth{JWTSecret: secret}).setAuthCookies(c, owner, 1); err != nil {
			t.Fatal(err)
		}
		c.Status(http.StatusNoContent)
	})
	wrapped := Wrapped{
		Entries: repository.Entries{Pool: pool}, AllowMockDate: true,
		Storage: storage.S3{PublicBaseURL: "https://media.test.invalid"},
	}
	router.GET("/stats/wrapped", middleware.Auth(secret), middleware.CSRF(), wrapped.Get)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/stats/wrapped?year=2028", nil))
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated: %d", w.Code)
	}
	w = httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/test-session", nil))
	cookies := w.Result().Cookies()
	get := func(query string, maxQueries int) models.WrappedResponse {
		t.Helper()
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/stats/wrapped?"+query, nil)
		req.Header.Set("X-Mock-Date", "2029-01-03")
		req.Header.Set("X-Time-Zone", "Asia/Yekaterinburg")
		for _, cookie := range cookies {
			req.AddCookie(cookie)
		}
		counter.count.Store(0)
		router.ServeHTTP(w, req)
		if w.Code != http.StatusOK || w.Header().Get("Cache-Control") != "private, no-store" || counter.count.Load() > int32(maxQueries) {
			t.Fatalf("query %s: status=%d, SQL queries=%d, body=%s", query, w.Code, counter.count.Load(), w.Body)
		}
		var got models.WrappedResponse
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		return got
	}
	got := get("year=2028", 5)
	if got.Mode != "full" || !got.GentleTone || got.Numbers.EntryCount != 15 || got.Numbers.WordCount != 30 ||
		got.Numbers.PhotoCount != 2 || got.Numbers.AudioCount != 1 || got.Numbers.AudioSeconds != 72 ||
		got.Archetype.TemplateKey != "wrapped.archetype.night_chronicler" ||
		!slices.Equal(got.AvailableYears, []int{2028, 2027, 2026}) {
		t.Fatalf("core: %+v", got)
	}
	if !got.PhotoMemories.Available || len(got.PhotoMemories.Items) != 1 ||
		got.PhotoMemories.Items[0].Date != "2028-02-28" || got.PhotoMemories.Items[0].PhotoURL == nil ||
		!strings.HasPrefix(*got.PhotoMemories.Items[0].PhotoURL, "https://media.test.invalid/") {
		t.Fatalf("photo memories: %+v", got.PhotoMemories)
	}
	if got.IntroDay.Date != "2028-01-01" || got.IntroDay.PhotoURL == nil ||
		!strings.HasPrefix(*got.IntroDay.PhotoURL, "https://media.test.invalid/") ||
		len(got.IntroDay.Tags) != 2 || got.Tags.Top[0].EntryCount != 15 {
		t.Fatalf("intro or normalized counts: %+v %+v", got.IntroDay, got.Tags)
	}
	if len(got.Receipt) != 12 || got.Receipt[1].Days != 29 || got.Receipt[1].EntryCount != 2 ||
		got.Receipt[3].AvgMood != nil || got.Streak.Days != 12 || got.Streak.ActiveMonth.Month != 1 {
		t.Fatalf("calendar: %+v %+v", got.Streak, got.Receipt)
	}
	if !got.TimeMachine.Available || got.TimeMachine.Previous.TopTag != "Rest" || got.TimeMachine.AvgMoodDelta != 1.9 {
		t.Fatalf("comparison: %+v", got.TimeMachine)
	}
	s := got.Social
	if !s.Available || s.TopSupporter.ID != friend || s.TopCommenter.ID != friend || s.TopSupporter.AvatarURL == nil ||
		*s.TopSupporter.AvatarURL != "/avatars/avatar1.jpg" || s.Received.Reactions != 1 || s.Received.Comments != 1 ||
		s.Given.Reactions != 1 || s.SignatureReaction.Reaction != "👏" || s.NewFriends != 1 ||
		s.SteadyAnchor == nil || s.SteadyAnchor.ID != friend || s.SteadyAnchor.Reactions != 1 || s.SteadyAnchor.Comments != 1 ||
		s.SteadyAnchor.AvatarURL == nil || *s.SteadyAnchor.AvatarURL != "/avatars/avatar1.jpg" ||
		s.TopRecipient == nil || s.TopRecipient.ID != friend || s.TopRecipient.Reactions != 1 ||
		s.TopRecipient.AvatarURL == nil || *s.TopRecipient.AvatarURL != "/avatars/avatar1.jpg" {
		t.Fatalf("social: %+v", s)
	}
	exec("DELETE FROM friendships WHERE requester_id = $1 AND addressee_id = $2", owner, friend)
	got = get("year=2028&compare_year=2026", 5)
	if got.Social.Available || got.TimeMachine.Previous.TopTag != "Music" {
		t.Fatalf("live privacy or selected comparison: %+v", got)
	}
	got = get("year=2026", 5)
	if got.Mode != "full" || got.TimeMachine.Available {
		t.Fatalf("first recap must not compare with years before launch: %+v", got)
	}
	got = get("year=2027", 1)
	if got.Mode != "insufficient_data" || got.EntriesUntilUnlock != 4 || got.IntroDay != nil {
		t.Fatalf("insufficient data: %+v", got)
	}
}
