package repository

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"moodshare/internal/models"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/hkdf"
)

const MaxActiveFriendInvites = 10

var (
	ErrInviteLimitReached          = errors.New("active invite link limit reached")
	ErrInviteNotFoundOrInactive    = errors.New("invite link not found or inactive")
	ErrInviteUnavailable           = errors.New("invite link unavailable")
	ErrInviteExpired               = errors.New("invite link expired")
	ErrInviteRevoked               = errors.New("invite link revoked")
	ErrInviteAlreadyUsed           = errors.New("invite link already used")
	ErrCannotInviteSelf            = errors.New("cannot use your own invite link")
	ErrAlreadyFriends              = errors.New("already friends")
	ErrFriendRequestAlreadySent    = errors.New("friend request already sent")
	ErrIncomingFriendRequestExists = errors.New("incoming friend request already exists")
)

type FriendInvites struct {
	Pool        *pgxpool.Pool
	TokenSecret string
}

// HashInviteToken returns the SHA-256 hex digest used to look up an invite token.
func HashInviteToken(rawToken string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(rawToken)))
	return hex.EncodeToString(sum[:])
}

// IsValidInviteTokenFormat performs basic structural validation on a candidate token.
func IsValidInviteTokenFormat(rawToken string) bool {
	trimmed := strings.TrimSpace(rawToken)
	if len(trimmed) < 16 || len(trimmed) > 128 {
		return false
	}
	for i := 0; i < len(trimmed); i++ {
		c := trimmed[i]
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_') {
			return false
		}
	}
	return true
}

func deriveInviteKey(secret string) ([]byte, error) {
	trimmed := strings.TrimSpace(secret)
	if trimmed == "" {
		return nil, errors.New("invite token secret is not configured")
	}
	reader := hkdf.New(
		sha256.New,
		[]byte(trimmed),
		[]byte("moodila-friend-invites-salt-v1"),
		[]byte("aes-256-gcm-key"),
	)
	key := make([]byte, 32)
	if _, err := io.ReadFull(reader, key); err != nil {
		return nil, fmt.Errorf("derive invite encryption key: %w", err)
	}
	return key, nil
}

func generateInviteToken() (string, string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", fmt.Errorf("generate invite random bytes: %w", err)
	}
	rawToken := base64.RawURLEncoding.EncodeToString(buf)
	return rawToken, HashInviteToken(rawToken), nil
}

func inviteCipherAAD(ownerID, tokenHash string) []byte {
	return []byte("friend-invite:v1:" + ownerID + ":" + tokenHash)
}

func encryptInviteToken(secret, ownerID, tokenHash, rawToken string) (string, error) {
	key, err := deriveInviteKey(secret)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", fmt.Errorf("init invite cipher: %w", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", fmt.Errorf("init invite gcm: %w", err)
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", fmt.Errorf("generate invite nonce: %w", err)
	}
	sealed := gcm.Seal(nonce, nonce, []byte(rawToken), inviteCipherAAD(ownerID, tokenHash))
	return base64.RawStdEncoding.EncodeToString(sealed), nil
}

func decryptInviteToken(secret, ownerID, tokenHash, encoded string) (string, error) {
	key, err := deriveInviteKey(secret)
	if err != nil {
		return "", err
	}
	payload, err := base64.RawStdEncoding.DecodeString(encoded)
	if err != nil {
		return "", errors.New("decode invite ciphertext")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", fmt.Errorf("init invite cipher: %w", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", fmt.Errorf("init invite gcm: %w", err)
	}
	nonceSize := gcm.NonceSize()
	if len(payload) <= nonceSize {
		return "", errors.New("invalid invite ciphertext")
	}
	nonce, ciphertext := payload[:nonceSize], payload[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, inviteCipherAAD(ownerID, tokenHash))
	if err != nil {
		return "", errors.New("decrypt invite token")
	}
	return string(plaintext), nil
}

func hashRedeemKey(viewerID, idempotencyKey string) string {
	trimmed := strings.TrimSpace(idempotencyKey)
	if trimmed == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(viewerID + ":" + trimmed))
	return hex.EncodeToString(sum[:])
}

func isBlockedBetweenTx(ctx context.Context, q dbQuerier, userA, userB string) (bool, error) {
	var isBlocked bool
	err := q.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM user_blocks
			WHERE (blocker_id = $1 AND blocked_id = $2)
			   OR (blocker_id = $2 AND blocked_id = $1)
		)`, userA, userB,
	).Scan(&isBlocked)
	return isBlocked, err
}

func mapFriendshipConflict(requesterID, viewerID, status string) error {
	switch status {
	case "accepted":
		return ErrAlreadyFriends
	case "pending":
		if requesterID == viewerID {
			return ErrFriendRequestAlreadySent
		}
		return ErrIncomingFriendRequestExists
	default:
		return ErrFriendRequestAlreadySent
	}
}

func (r FriendInvites) Create(ctx context.Context, ownerID string) (models.CreatedFriendInvite, error) {
	if r.Pool == nil {
		return models.CreatedFriendInvite{}, errors.New("database pool unavailable")
	}

	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return models.CreatedFriendInvite{}, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var lockedOwnerID string
	err = tx.QueryRow(ctx, `
		SELECT id
		FROM users
		WHERE id = $1 AND deleted_at IS NULL
		FOR UPDATE`, ownerID,
	).Scan(&lockedOwnerID)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.CreatedFriendInvite{}, ErrUserNotFound
	}
	if err != nil {
		return models.CreatedFriendInvite{}, fmt.Errorf("lock invite owner: %w", err)
	}

	var activeCount int
	err = tx.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM friend_invites
		WHERE owner_id = $1
		  AND revoked_at IS NULL
		  AND used_at IS NULL
		  AND expires_at > now()`, ownerID,
	).Scan(&activeCount)
	if err != nil {
		return models.CreatedFriendInvite{}, fmt.Errorf("count active invites: %w", err)
	}
	if activeCount >= MaxActiveFriendInvites {
		return models.CreatedFriendInvite{}, ErrInviteLimitReached
	}

	rawToken, tokenHash, err := generateInviteToken()
	if err != nil {
		return models.CreatedFriendInvite{}, err
	}
	ciphertext, err := encryptInviteToken(r.TokenSecret, ownerID, tokenHash, rawToken)
	if err != nil {
		return models.CreatedFriendInvite{}, err
	}

	var invite models.FriendInvite
	err = tx.QueryRow(ctx, `
		INSERT INTO friend_invites (owner_id, token_hash, token_ciphertext, expires_at)
		VALUES ($1, $2, $3, now() + INTERVAL '7 days')
		RETURNING id, created_at, expires_at`,
		ownerID, tokenHash, ciphertext,
	).Scan(&invite.ID, &invite.CreatedAt, &invite.ExpiresAt)
	if err != nil {
		return models.CreatedFriendInvite{}, fmt.Errorf("insert friend invite: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return models.CreatedFriendInvite{}, fmt.Errorf("commit friend invite: %w", err)
	}

	return models.CreatedFriendInvite{
		Invite: invite,
		Token:  rawToken,
	}, nil
}

func (r FriendInvites) ListActive(ctx context.Context, ownerID string) ([]models.FriendInvite, error) {
	if r.Pool == nil {
		return nil, errors.New("database pool unavailable")
	}

	rows, err := r.Pool.Query(ctx, `
		SELECT id, created_at, expires_at
		FROM friend_invites
		WHERE owner_id = $1
		  AND revoked_at IS NULL
		  AND used_at IS NULL
		  AND expires_at > now()
		ORDER BY created_at DESC, id DESC`, ownerID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	invites := make([]models.FriendInvite, 0)
	for rows.Next() {
		var item models.FriendInvite
		if err := rows.Scan(&item.ID, &item.CreatedAt, &item.ExpiresAt); err != nil {
			return nil, err
		}
		invites = append(invites, item)
	}
	return invites, rows.Err()
}

func (r FriendInvites) CopyToken(ctx context.Context, ownerID, inviteID string) (string, error) {
	if r.Pool == nil {
		return "", errors.New("database pool unavailable")
	}

	var tokenHash, ciphertext string
	err := r.Pool.QueryRow(ctx, `
		SELECT fi.token_hash, fi.token_ciphertext
		FROM friend_invites fi
		JOIN users u ON u.id = fi.owner_id
		WHERE fi.id = $1
		  AND fi.owner_id = $2
		  AND u.deleted_at IS NULL
		  AND fi.revoked_at IS NULL
		  AND fi.used_at IS NULL
		  AND fi.expires_at > now()`,
		inviteID, ownerID,
	).Scan(&tokenHash, &ciphertext)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrInviteNotFoundOrInactive
	}
	if err != nil {
		return "", fmt.Errorf("load invite ciphertext: %w", err)
	}

	rawToken, err := decryptInviteToken(r.TokenSecret, ownerID, tokenHash, ciphertext)
	if err != nil {
		return "", err
	}
	return rawToken, nil
}

func (r FriendInvites) Revoke(ctx context.Context, ownerID, inviteID string) error {
	if r.Pool == nil {
		return errors.New("database pool unavailable")
	}

	cmd, err := r.Pool.Exec(ctx, `
		UPDATE friend_invites
		SET revoked_at = now()
		WHERE id = $1
		  AND owner_id = $2
		  AND revoked_at IS NULL
		  AND used_at IS NULL`,
		inviteID, ownerID,
	)
	if err != nil {
		return fmt.Errorf("revoke invite: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return ErrInviteNotFoundOrInactive
	}
	return nil
}

func (r FriendInvites) Inspect(ctx context.Context, viewerID, rawToken string) (models.FriendInviteInspection, error) {
	if r.Pool == nil {
		return models.FriendInviteInspection{}, errors.New("database pool unavailable")
	}

	var viewerActive bool
	if err := r.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE id = $1 AND deleted_at IS NULL)`, viewerID).Scan(&viewerActive); err != nil {
		return models.FriendInviteInspection{}, err
	}
	if !viewerActive || !IsValidInviteTokenFormat(rawToken) {
		return models.FriendInviteInspection{Status: "unavailable"}, nil
	}

	tokenHash := HashInviteToken(rawToken)

	var (
		ownerID     string
		expiresAt   time.Time
		isRevoked   bool
		isUsed      bool
		isExpired   bool
		username    string
		displayName string
		avatarURL   *string
		ownerActive bool
	)
	err := r.Pool.QueryRow(ctx, `
		SELECT fi.owner_id, fi.expires_at,
		       (fi.revoked_at IS NOT NULL) AS is_revoked,
		       (fi.used_at IS NOT NULL) AS is_used,
		       (fi.expires_at <= now()) AS is_expired,
		       u.username, u.display_name, u.avatar_url,
		       (u.deleted_at IS NULL) AS owner_active
		FROM friend_invites fi
		JOIN users u ON u.id = fi.owner_id
		WHERE fi.token_hash = $1`,
		tokenHash,
	).Scan(
		&ownerID, &expiresAt, &isRevoked, &isUsed, &isExpired,
		&username, &displayName, &avatarURL, &ownerActive,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.FriendInviteInspection{Status: "unavailable"}, nil
	}
	if err != nil {
		return models.FriendInviteInspection{}, err
	}
	if !ownerActive {
		return models.FriendInviteInspection{Status: "unavailable"}, nil
	}

	isBlocked, err := isBlockedBetweenTx(ctx, r.Pool, viewerID, ownerID)
	if err != nil {
		return models.FriendInviteInspection{}, err
	}
	if isBlocked {
		return models.FriendInviteInspection{Status: "unavailable"}, nil
	}

	if isRevoked {
		return models.FriendInviteInspection{Status: "revoked"}, nil
	}
	if isUsed {
		return models.FriendInviteInspection{Status: "used"}, nil
	}
	if isExpired {
		return models.FriendInviteInspection{Status: "expired"}, nil
	}
	owner := &models.FriendInviteOwner{
		ID:          ownerID,
		Username:    username,
		DisplayName: displayName,
		AvatarURL:   avatarURL,
	}

	if ownerID == viewerID {
		return models.FriendInviteInspection{
			Status: "self",
			Owner:  owner,
		}, nil
	}

	var friendshipID, requesterID, status string
	err = r.Pool.QueryRow(ctx, `
		SELECT id, requester_id, status
		FROM friendships
		WHERE LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
		  AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid)`,
		viewerID, ownerID,
	).Scan(&friendshipID, &requesterID, &status)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && status == "declined") {
		return models.FriendInviteInspection{
			Status:    "can_request",
			Owner:     owner,
			ExpiresAt: &expiresAt,
		}, nil
	}
	if err != nil {
		return models.FriendInviteInspection{}, err
	}

	switch status {
	case "accepted":
		return models.FriendInviteInspection{
			Status:       "already_friends",
			Owner:        owner,
			FriendshipID: &friendshipID,
		}, nil
	case "pending":
		if requesterID == viewerID {
			return models.FriendInviteInspection{
				Status:       "request_already_sent",
				Owner:        owner,
				FriendshipID: &friendshipID,
			}, nil
		}
		return models.FriendInviteInspection{
			Status:       "incoming_request_exists",
			Owner:        owner,
			FriendshipID: &friendshipID,
		}, nil
	default:
		return models.FriendInviteInspection{
			Status:    "can_request",
			Owner:     owner,
			ExpiresAt: &expiresAt,
		}, nil
	}
}

func (r FriendInvites) Redeem(ctx context.Context, viewerID, rawToken, idempotencyKey string) (models.RedeemFriendInviteResult, error) {
	if r.Pool == nil {
		return models.RedeemFriendInviteResult{}, errors.New("database pool unavailable")
	}
	if !IsValidInviteTokenFormat(rawToken) {
		return models.RedeemFriendInviteResult{}, ErrInviteUnavailable
	}

	tokenHash := HashInviteToken(rawToken)
	redeemKeyHash := hashRedeemKey(viewerID, idempotencyKey)

	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return models.RedeemFriendInviteResult{}, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var viewerActive bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE id = $1 AND deleted_at IS NULL)`, viewerID).Scan(&viewerActive); err != nil {
		return models.RedeemFriendInviteResult{}, err
	}
	if !viewerActive {
		return models.RedeemFriendInviteResult{}, ErrUserNotFound
	}

	var (
		inviteID         string
		ownerID          string
		isRevoked        bool
		isUsed           bool
		isExpired        bool
		usedByUserID     *string
		usedFriendshipID *string
		storedRedeemKey  *string
		ownerActive      bool
	)
	err = tx.QueryRow(ctx, `
		SELECT fi.id, fi.owner_id,
		       (fi.revoked_at IS NOT NULL) AS is_revoked,
		       (fi.used_at IS NOT NULL) AS is_used,
		       (fi.expires_at <= now()) AS is_expired,
		       fi.used_by_user_id, fi.used_friendship_id, fi.redeem_key,
		       (u.deleted_at IS NULL) AS owner_active
		FROM friend_invites fi
		JOIN users u ON u.id = fi.owner_id
		WHERE fi.token_hash = $1
		FOR UPDATE OF fi`,
		tokenHash,
	).Scan(
		&inviteID, &ownerID, &isRevoked, &isUsed, &isExpired,
		&usedByUserID, &usedFriendshipID, &storedRedeemKey, &ownerActive,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.RedeemFriendInviteResult{}, ErrInviteUnavailable
	}
	if err != nil {
		return models.RedeemFriendInviteResult{}, fmt.Errorf("lock friend invite: %w", err)
	}

	if ownerID == viewerID {
		return models.RedeemFriendInviteResult{}, ErrCannotInviteSelf
	}
	if !ownerActive {
		return models.RedeemFriendInviteResult{}, ErrInviteUnavailable
	}

	isBlocked, err := isBlockedBetweenTx(ctx, tx, viewerID, ownerID)
	if err != nil {
		return models.RedeemFriendInviteResult{}, err
	}
	if isBlocked {
		return models.RedeemFriendInviteResult{}, ErrInviteUnavailable
	}

	if isRevoked {
		return models.RedeemFriendInviteResult{}, ErrInviteRevoked
	}
	if isUsed {
		if usedByUserID != nil && *usedByUserID == viewerID &&
			storedRedeemKey != nil && redeemKeyHash != "" && *storedRedeemKey == redeemKeyHash &&
			usedFriendshipID != nil {
			var existing models.Friendship
			err := tx.QueryRow(ctx, `
				SELECT id, requester_id, addressee_id, status, created_at, updated_at
				FROM friendships
				WHERE id = $1`,
				*usedFriendshipID,
			).Scan(
				&existing.ID, &existing.RequesterID, &existing.AddresseeID,
				&existing.Status, &existing.CreatedAt, &existing.UpdatedAt,
			)
			if err == nil {
				if commitErr := tx.Commit(ctx); commitErr != nil {
					return models.RedeemFriendInviteResult{}, fmt.Errorf("commit idempotent replay: %w", commitErr)
				}
				return models.RedeemFriendInviteResult{
					Friendship: existing,
					CreatedNow: false,
				}, nil
			}
			if !errors.Is(err, pgx.ErrNoRows) {
				return models.RedeemFriendInviteResult{}, err
			}
		}
		return models.RedeemFriendInviteResult{}, ErrInviteAlreadyUsed
	}
	if isExpired {
		return models.RedeemFriendInviteResult{}, ErrInviteExpired
	}

	var existingID, existingReqID, existingStatus string
	err = tx.QueryRow(ctx, `
		SELECT id, requester_id, status
		FROM friendships
		WHERE LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
		  AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid)
		FOR UPDATE`,
		viewerID, ownerID,
	).Scan(&existingID, &existingReqID, &existingStatus)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return models.RedeemFriendInviteResult{}, err
	}

	var friendship models.Friendship
	if err == nil {
		if existingStatus != "declined" {
			return models.RedeemFriendInviteResult{}, mapFriendshipConflict(existingReqID, viewerID, existingStatus)
		}
		err = tx.QueryRow(ctx, `
			UPDATE friendships
			SET requester_id = $2,
			    addressee_id = $3,
			    status = 'pending',
			    updated_at = now()
			WHERE id = $1 AND status = 'declined'
			RETURNING id, requester_id, addressee_id, status, created_at, updated_at`,
			existingID, viewerID, ownerID,
		).Scan(
			&friendship.ID, &friendship.RequesterID, &friendship.AddresseeID,
			&friendship.Status, &friendship.CreatedAt, &friendship.UpdatedAt,
		)
		if err != nil {
			return models.RedeemFriendInviteResult{}, err
		}
	} else {
		err = tx.QueryRow(ctx, `
			INSERT INTO friendships (requester_id, addressee_id)
			VALUES ($1, $2)
			ON CONFLICT (
				LEAST(requester_id, addressee_id),
				GREATEST(requester_id, addressee_id)
			) DO UPDATE
			SET requester_id = EXCLUDED.requester_id,
			    addressee_id = EXCLUDED.addressee_id,
			    status = 'pending',
			    updated_at = now()
			WHERE friendships.status = 'declined'
			RETURNING id, requester_id, addressee_id, status, created_at, updated_at`,
			viewerID, ownerID,
		).Scan(
			&friendship.ID, &friendship.RequesterID, &friendship.AddresseeID,
			&friendship.Status, &friendship.CreatedAt, &friendship.UpdatedAt,
		)
		if errors.Is(err, pgx.ErrNoRows) {
			var curReqID, curStatus string
			if qErr := tx.QueryRow(ctx, `
				SELECT requester_id, status
				FROM friendships
				WHERE LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
				  AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid)`,
				viewerID, ownerID,
			).Scan(&curReqID, &curStatus); qErr == nil {
				return models.RedeemFriendInviteResult{}, mapFriendshipConflict(curReqID, viewerID, curStatus)
			}
			return models.RedeemFriendInviteResult{}, ErrFriendRequestAlreadySent
		}
		if err != nil {
			return models.RedeemFriendInviteResult{}, err
		}
	}

	cmd, err := tx.Exec(ctx, `
		UPDATE friend_invites
		SET used_at = now(),
		    used_by_user_id = $2,
		    used_friendship_id = $3,
		    redeem_key = NULLIF($4, '')
		WHERE id = $1
		  AND used_at IS NULL
		  AND revoked_at IS NULL`,
		inviteID, viewerID, friendship.ID, redeemKeyHash,
	)
	if err != nil {
		return models.RedeemFriendInviteResult{}, fmt.Errorf("mark invite used: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return models.RedeemFriendInviteResult{}, ErrInviteAlreadyUsed
	}

	notifID, _, err := (Notifications{Pool: r.Pool}).CreateInTx(ctx, tx, ownerID, viewerID, "friend_request", &friendship.ID, nil)
	if err != nil {
		return models.RedeemFriendInviteResult{}, fmt.Errorf("create friend request notification: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return models.RedeemFriendInviteResult{}, fmt.Errorf("commit redeem tx: %w", err)
	}

	return models.RedeemFriendInviteResult{
		Friendship:     friendship,
		CreatedNow:     true,
		NotificationID: notifID,
	}, nil
}
