package repository

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"moodshare/internal/db"

	"github.com/jackc/pgx/v5"
)

func TestUsers_NilPoolGuards(t *testing.T) {
	ctx := context.Background()
	repo := Users{Pool: nil}
	const userID = "00000000-0000-0000-0000-000000000001"

	if err := repo.SetPassword(ctx, userID, "newpassword123"); err == nil {
		t.Error("expected error from SetPassword with nil pool")
	}
	if err := repo.InvalidateTokens(ctx, userID); err == nil {
		t.Error("expected error from InvalidateTokens with nil pool")
	}
	if err := repo.VerifyEmail(ctx, userID); err == nil {
		t.Error("expected error from VerifyEmail with nil pool")
	}
	if err := repo.DeleteAccount(ctx, userID); err == nil {
		t.Error("expected error from DeleteAccount with nil pool")
	}
}

func TestUsers_DeleteAccountIntegration(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}

	ctx := context.Background()
	pool, err := db.Connect(ctx, dsn)
	if err != nil {
		t.Fatalf("db.Connect: %v", err)
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool, nil); err != nil {
		t.Fatalf("db.Migrate: %v", err)
	}

	repo := Users{Pool: pool}
	suffix := fmt.Sprintf("%d", time.Now().UnixNano())
	email := fmt.Sprintf("del_test_%s@example.com", suffix)
	username := fmt.Sprintf("del_test_%s", suffix[:12])

	user, err := repo.Create(ctx, email, username, "Delete Test", "hashed-password")
	if err != nil {
		t.Fatalf("Users.Create: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `DELETE FROM users WHERE id = $1`, user.ID)
	})

	initialVersion := user.TokenVersion

	if err := repo.DeleteAccount(ctx, user.ID); err != nil {
		t.Fatalf("Users.DeleteAccount: %v", err)
	}

	// Deleted user must no longer be returned by ByID.
	if _, err := repo.ByID(ctx, user.ID); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("expected pgx.ErrNoRows from ByID after DeleteAccount, got %v", err)
	}

	// Verify anonymization and token_version increment directly in DB.
	var (
		gotEmail        string
		gotUsername     string
		gotDisplayName  string
		gotPasswordHash *string
		gotDeletedAt    *time.Time
		gotTokenVersion int
	)
	err = pool.QueryRow(ctx, `
		SELECT email, username, display_name, password_hash, deleted_at, token_version
		FROM users WHERE id = $1`, user.ID,
	).Scan(&gotEmail, &gotUsername, &gotDisplayName, &gotPasswordHash, &gotDeletedAt, &gotTokenVersion)
	if err != nil {
		t.Fatalf("query deleted user row: %v", err)
	}

	if !strings.HasPrefix(gotEmail, "deleted_") || !strings.HasSuffix(gotEmail, "@deleted.local") {
		t.Errorf("expected anonymized email, got %q", gotEmail)
	}
	if !strings.HasPrefix(gotUsername, "deleted_") {
		t.Errorf("expected anonymized username, got %q", gotUsername)
	}
	if gotDisplayName != "Deleted User" {
		t.Errorf("expected display_name 'Deleted User', got %q", gotDisplayName)
	}
	if gotPasswordHash != nil {
		t.Errorf("expected NULL password_hash, got %q", *gotPasswordHash)
	}
	if gotDeletedAt == nil {
		t.Error("expected non-NULL deleted_at")
	}
	if gotTokenVersion <= initialVersion {
		t.Errorf("expected token_version > %d after DeleteAccount, got %d", initialVersion, gotTokenVersion)
	}
}
