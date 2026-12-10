package repository

import (
	"context"
	"errors"
	"fmt"

	"moodshare/internal/models"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

type Users struct {
	Pool *pgxpool.Pool
}

func (r Users) SetPassword(ctx context.Context, userID string, newPassword string) error {
	if r.Pool == nil {
		return errors.New("database pool unavailable")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}

	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	cmd, err := tx.Exec(ctx, `
		UPDATE users
		SET password_hash = $2,
		    token_version = token_version + 1
		WHERE id = $1 AND deleted_at IS NULL`,
		userID, string(hash),
	)
	if err != nil {
		return fmt.Errorf("update user password: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return errors.New("user not found")
	}

	_, err = tx.Exec(ctx, `
		UPDATE password_reset_tokens
		SET used_at = now()
		WHERE user_id = $1 AND used_at IS NULL`,
		userID,
	)
	if err != nil {
		return fmt.Errorf("invalidate remaining tokens: %w", err)
	}

	_, err = tx.Exec(ctx, `
		UPDATE account_deletion_tokens
		SET used_at = now()
		WHERE user_id = $1 AND used_at IS NULL`,
		userID,
	)
	if err != nil {
		return fmt.Errorf("invalidate account deletion tokens: %w", err)
	}

	return tx.Commit(ctx)
}

func (r Users) InvalidateTokens(ctx context.Context, userID string) error {
	if r.Pool == nil {
		return errors.New("database pool unavailable")
	}
	_, err := r.Pool.Exec(ctx, `
		UPDATE users
		SET token_version = token_version + 1
		WHERE id = $1 AND deleted_at IS NULL`,
		userID,
	)
	if err != nil {
		return fmt.Errorf("invalidate tokens: %w", err)
	}
	return nil
}

func (r Users) Create(ctx context.Context, email, username, displayName, passwordHash string) (models.User, error) {
	var user models.User
	err := r.Pool.QueryRow(ctx, `
		INSERT INTO users (email, username, display_name, password_hash)
		VALUES ($1, $2, $3, $4)
		RETURNING id, email, password_hash, username, display_name, avatar_url, is_admin, token_version, email_verified_at, created_at`,
		email, username, displayName, passwordHash,
	).Scan(&user.ID, &user.Email, &user.PasswordHash, &user.Username, &user.DisplayName, &user.AvatarURL, &user.IsAdmin, &user.TokenVersion, &user.EmailVerifiedAt, &user.CreatedAt)
	if err == nil {
		user.IsVerified = user.EmailVerifiedAt != nil
	}
	return user, err
}

func (r Users) ByEmail(ctx context.Context, email string) (models.User, error) {
	var user models.User
	err := r.Pool.QueryRow(ctx, `
		SELECT id, email, password_hash, username, display_name, avatar_url, is_admin, token_version, email_verified_at, created_at
		FROM users WHERE (email = $1 OR username = $1) AND deleted_at IS NULL`,
		email,
	).Scan(&user.ID, &user.Email, &user.PasswordHash, &user.Username, &user.DisplayName, &user.AvatarURL, &user.IsAdmin, &user.TokenVersion, &user.EmailVerifiedAt, &user.CreatedAt)
	if err == nil {
		user.IsVerified = user.EmailVerifiedAt != nil
	}
	return user, err
}

func (r Users) ByExactEmail(ctx context.Context, email string) (models.User, error) {
	var user models.User
	err := r.Pool.QueryRow(ctx, `
		SELECT id, email, password_hash, username, display_name, avatar_url, is_admin, token_version, email_verified_at, created_at
		FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL`,
		email,
	).Scan(&user.ID, &user.Email, &user.PasswordHash, &user.Username, &user.DisplayName, &user.AvatarURL, &user.IsAdmin, &user.TokenVersion, &user.EmailVerifiedAt, &user.CreatedAt)
	if err == nil {
		user.IsVerified = user.EmailVerifiedAt != nil
	}
	return user, err
}

func (r Users) ByID(ctx context.Context, id string) (models.User, error) {
	var user models.User
	err := r.Pool.QueryRow(ctx, `
		SELECT id, email, password_hash, username, display_name, avatar_url, is_admin, token_version, email_verified_at, created_at
		FROM users WHERE id = $1 AND deleted_at IS NULL`, id,
	).Scan(&user.ID, &user.Email, &user.PasswordHash, &user.Username, &user.DisplayName, &user.AvatarURL, &user.IsAdmin, &user.TokenVersion, &user.EmailVerifiedAt, &user.CreatedAt)
	if err == nil {
		user.IsVerified = user.EmailVerifiedAt != nil
	}
	return user, err
}

func (r Users) UpdateProfile(ctx context.Context, id string, displayName, avatarURL *string) (models.User, error) {
	var user models.User
	err := r.Pool.QueryRow(ctx, `
		UPDATE users
		SET display_name = COALESCE($2, display_name),
		    avatar_url = CASE WHEN $3::text IS NULL THEN avatar_url ELSE NULLIF($3, '') END
		WHERE id = $1 AND deleted_at IS NULL
		RETURNING id, email, password_hash, username, display_name, avatar_url, is_admin, token_version, email_verified_at, created_at`,
		id, displayName, avatarURL,
	).Scan(&user.ID, &user.Email, &user.PasswordHash, &user.Username, &user.DisplayName, &user.AvatarURL, &user.IsAdmin, &user.TokenVersion, &user.EmailVerifiedAt, &user.CreatedAt)
	if err == nil {
		user.IsVerified = user.EmailVerifiedAt != nil
	}
	return user, err
}

func (r Users) VerifyEmail(ctx context.Context, userID string) error {
	if r.Pool == nil {
		return errors.New("database pool unavailable")
	}
	cmd, err := r.Pool.Exec(ctx, `
		UPDATE users
		SET email_verified_at = now()
		WHERE id = $1 AND email_verified_at IS NULL AND deleted_at IS NULL`,
		userID,
	)
	if err != nil {
		return fmt.Errorf("verify email: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return errors.New("user not found or already verified")
	}
	return nil
}

func (r Users) DeleteAccount(ctx context.Context, userID string) error {
	_, err := r.DeleteAccountWithMedia(ctx, userID)
	return err
}

func (r Users) DeleteAccountWithMedia(ctx context.Context, userID string) ([]string, error) {
	if r.Pool == nil {
		return nil, errors.New("database pool unavailable")
	}

	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var mediaURLs []string

	// Collect avatar and entry attachments before anonymizing user row
	var avatarURL *string
	if err := tx.QueryRow(ctx, `SELECT avatar_url FROM users WHERE id = $1 AND deleted_at IS NULL`, userID).Scan(&avatarURL); err == nil {
		if avatarURL != nil && *avatarURL != "" {
			mediaURLs = append(mediaURLs, *avatarURL)
		}
	}

	mediaRows, err := tx.Query(ctx, `
		SELECT photo_url, audio_url
		FROM entries
		WHERE user_id = $1 AND (photo_url IS NOT NULL OR audio_url IS NOT NULL)`, userID)
	if err != nil {
		return nil, fmt.Errorf("collect user media: %w", err)
	}
	for mediaRows.Next() {
		var photoURL, audioURL *string
		if err := mediaRows.Scan(&photoURL, &audioURL); err != nil {
			mediaRows.Close()
			return nil, fmt.Errorf("scan user media: %w", err)
		}
		if photoURL != nil && *photoURL != "" {
			mediaURLs = append(mediaURLs, *photoURL)
		}
		if audioURL != nil && *audioURL != "" {
			mediaURLs = append(mediaURLs, *audioURL)
		}
	}
	if err := mediaRows.Err(); err != nil {
		mediaRows.Close()
		return nil, fmt.Errorf("iterate user media: %w", err)
	}
	mediaRows.Close()

	// 1. Soft delete, anonymize user record, and increment token_version to revoke refresh tokens
	cmd, err := tx.Exec(ctx, `
		UPDATE users
		SET email = 'deleted_' || id || '@deleted.local',
		    username = 'deleted_' || id,
		    display_name = 'Deleted User',
		    avatar_url = NULL,
		    password_hash = NULL,
		    token_version = token_version + 1,
		    deleted_at = now()
		WHERE id = $1 AND deleted_at IS NULL`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("anonymize user: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return nil, errors.New("user not found or already deleted")
	}

	// 2. Hide all entries and clear stored attachment references
	if _, err = tx.Exec(ctx, `UPDATE entries SET is_hidden = true, photo_url = NULL, audio_url = NULL WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("hide entries: %w", err)
	}

	// 3. Delete friendships involving the user
	if _, err = tx.Exec(ctx, `DELETE FROM friendships WHERE requester_id = $1 OR addressee_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete friendships: %w", err)
	}

	// 4. Delete friend visibility defaults and overrides involving the user
	if _, err = tx.Exec(ctx, `DELETE FROM user_friend_visibility WHERE user_id = $1 OR friend_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete user_friend_visibility: %w", err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM entry_friend_visibility WHERE friend_id = $1 OR entry_id IN (SELECT id FROM entries WHERE user_id = $1)`, userID); err != nil {
		return nil, fmt.Errorf("delete entry_friend_visibility: %w", err)
	}

	// 5. Delete push subscriptions, notification settings, and announcement state
	if _, err = tx.Exec(ctx, `DELETE FROM push_subscriptions WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete push_subscriptions: %w", err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM notification_settings WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete notification_settings: %w", err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM announcement_user_state WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete announcement_user_state: %w", err)
	}

	// 6. Delete incoming notifications (where user is recipient)
	if _, err = tx.Exec(ctx, `DELETE FROM notifications WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete incoming notifications: %w", err)
	}

	// 7. Delete outgoing friend notifications (where user is actor)
	if _, err = tx.Exec(ctx, `DELETE FROM notifications WHERE actor_id = $1 AND type IN ('friend_request', 'friend_accept')`, userID); err != nil {
		return nil, fmt.Errorf("delete outgoing friend notifications: %w", err)
	}

	// 8. Invalidate active password reset, deletion, and email verification tokens
	if _, err = tx.Exec(ctx, `UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, userID); err != nil {
		return nil, fmt.Errorf("invalidate password reset tokens: %w", err)
	}
	if _, err = tx.Exec(ctx, `UPDATE account_deletion_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, userID); err != nil {
		return nil, fmt.Errorf("invalidate deletion tokens: %w", err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM email_verification_tokens WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete email verification tokens: %w", err)
	}

	// 9. Remove blocks and friend invites involving the deleted user
	if _, err = tx.Exec(ctx, `DELETE FROM user_blocks WHERE blocker_id = $1 OR blocked_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete user blocks: %w", err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM friend_invites WHERE owner_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("delete friend invites: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return mediaURLs, nil
}
