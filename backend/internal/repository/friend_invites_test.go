package repository

import (
	"context"
	"errors"
	"fmt"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"moodshare/internal/db"
	"moodshare/internal/models"

	"github.com/jackc/pgx/v5"
)

func TestFriendInviteTokenCryptoUnit(t *testing.T) {
	raw, hash, err := generateInviteToken()
	if err != nil {
		t.Fatalf("generateInviteToken: %v", err)
	}
	if !IsValidInviteTokenFormat(raw) {
		t.Fatalf("generated token failed format check: %q", raw)
	}
	if len(hash) != 64 || hash != HashInviteToken(raw) {
		t.Fatalf("unexpected token hash: %q", hash)
	}
	if IsValidInviteTokenFormat("short") || IsValidInviteTokenFormat("bad token spaces!") {
		t.Fatal("invalid token format accepted")
	}

	secret := "test-jwt-secret-must-be-at-least-32-bytes"
	ownerID := "550e8400-e29b-41d4-a716-446655440000"
	ciphertext, err := encryptInviteToken(secret, ownerID, hash, raw)
	if err != nil {
		t.Fatalf("encryptInviteToken: %v", err)
	}
	if ciphertext == raw {
		t.Fatal("ciphertext must not match plaintext token")
	}
	decrypted, err := decryptInviteToken(secret, ownerID, hash, ciphertext)
	if err != nil || decrypted != raw {
		t.Fatalf("decryptInviteToken failed: got=%q err=%v", decrypted, err)
	}

	// Tampered ownerID, hash, or wrong secret must fail authentication
	if _, err := decryptInviteToken(secret, "660e8400-e29b-41d4-a716-446655440000", hash, ciphertext); err == nil {
		t.Fatal("expected decryption failure with wrong ownerID")
	}
	if _, err := decryptInviteToken(secret, ownerID, stringsRepeat("0", 64), ciphertext); err == nil {
		t.Fatal("expected decryption failure with wrong tokenHash")
	}
	if _, err := decryptInviteToken("different-secret-value-for-test-only", ownerID, hash, ciphertext); err == nil {
		t.Fatal("expected decryption failure with wrong secret")
	}
}

func stringsRepeat(s string, count int) string {
	out := make([]byte, 0, len(s)*count)
	for i := 0; i < count; i++ {
		out = append(out, s...)
	}
	return string(out)
}

func TestFriendInvitesIntegration(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool, nil); err != nil {
		t.Fatal(err)
	}

	users := Users{Pool: pool}
	friends := Friends{Pool: pool}
	blocks := Blocks{Pool: pool}
	entries := Entries{Pool: pool}
	invites := FriendInvites{
		Pool:        pool,
		TokenSecret: "integration-test-secret-0123456789abcdef",
	}

	var seq atomic.Int64
	createUser := func(prefix string) models.User {
		t.Helper()
		suffix := fmt.Sprintf("%s_%d_%d", prefix, time.Now().UnixNano(), seq.Add(1))
		u, err := users.Create(ctx, suffix+"@example.test", suffix, "Display "+prefix, "hash")
		if err != nil {
			t.Fatalf("create user %s: %v", prefix, err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `DELETE FROM users WHERE id = $1`, u.ID)
		})
		return u
	}

	t.Run("lifecycle, 7-day TTL, re-copy, revoke, expired slot release, and limit=10", func(t *testing.T) {
		owner := createUser("owner")
		other := createUser("other")

		var first models.CreatedFriendInvite
		for i := 0; i < MaxActiveFriendInvites; i++ {
			created, err := invites.Create(ctx, owner.ID)
			if err != nil {
				t.Fatalf("create invite %d: %v", i, err)
			}
			if i == 0 {
				first = created
			}
			ttl := created.Invite.ExpiresAt.Sub(created.Invite.CreatedAt)
			if ttl < 6*24*time.Hour+23*time.Hour || ttl > 7*24*time.Hour+time.Minute {
				t.Fatalf("expected ~7d TTL, got %v", ttl)
			}
		}

		// 11th active invite must fail with ErrInviteLimitReached
		if _, err := invites.Create(ctx, owner.ID); !errors.Is(err, ErrInviteLimitReached) {
			t.Fatalf("expected ErrInviteLimitReached on 11th link, got %v", err)
		}

		// Active list has 10 items
		active, err := invites.ListActive(ctx, owner.ID)
		if err != nil || len(active) != MaxActiveFriendInvites {
			t.Fatalf("expected %d active invites, got %d (%v)", MaxActiveFriendInvites, len(active), err)
		}

		// Re-copy works for owner, fails for non-owner
		copied, err := invites.CopyToken(ctx, owner.ID, first.Invite.ID)
		if err != nil || copied != first.Token {
			t.Fatalf("CopyToken mismatch: got=%q want=%q err=%v", copied, first.Token, err)
		}
		if _, err := invites.CopyToken(ctx, other.ID, first.Invite.ID); !errors.Is(err, ErrInviteNotFoundOrInactive) {
			t.Fatalf("non-owner CopyToken should fail, got %v", err)
		}

		// Revoke frees 1 slot and removes from active list & blocks CopyToken & Redeem
		if err := invites.Revoke(ctx, owner.ID, first.Invite.ID); err != nil {
			t.Fatalf("Revoke: %v", err)
		}
		if _, err := invites.CopyToken(ctx, owner.ID, first.Invite.ID); !errors.Is(err, ErrInviteNotFoundOrInactive) {
			t.Fatalf("revoked CopyToken should fail, got %v", err)
		}
		inspectedRevoked, err := invites.Inspect(ctx, other.ID, first.Token)
		if err != nil || inspectedRevoked.Status != "revoked" {
			t.Fatalf("expected revoked status on inspect, got %+v (%v)", inspectedRevoked, err)
		}
		if _, err := invites.Redeem(ctx, other.ID, first.Token, "revoked-key"); !errors.Is(err, ErrInviteRevoked) {
			t.Fatalf("expected ErrInviteRevoked on redeem, got %v", err)
		}

		// Slot freed -> creating a new invite succeeds
		replacement, err := invites.Create(ctx, owner.ID)
		if err != nil {
			t.Fatalf("expected slot freed after revoke, got %v", err)
		}

		// Expiring a link also frees a slot and blocks Copy/Redeem
		if _, err := pool.Exec(ctx, `UPDATE friend_invites SET expires_at = now() - INTERVAL '1 minute' WHERE id = $1`, replacement.Invite.ID); err != nil {
			t.Fatal(err)
		}
		inspectedExpired, err := invites.Inspect(ctx, other.ID, replacement.Token)
		if err != nil || inspectedExpired.Status != "expired" {
			t.Fatalf("expected expired status on inspect, got %+v (%v)", inspectedExpired, err)
		}
		if _, err := invites.CopyToken(ctx, owner.ID, replacement.Invite.ID); !errors.Is(err, ErrInviteNotFoundOrInactive) {
			t.Fatalf("expired CopyToken should fail, got %v", err)
		}
		if _, err := invites.Redeem(ctx, other.ID, replacement.Token, "expired-key"); !errors.Is(err, ErrInviteExpired) {
			t.Fatalf("expected ErrInviteExpired on redeem, got %v", err)
		}
		activeAfterExpire, err := invites.ListActive(ctx, owner.ID)
		if err != nil || len(activeAfterExpire) != MaxActiveFriendInvites-1 {
			t.Fatalf("expected 9 active after expire, got %d (%v)", len(activeAfterExpire), err)
		}
		if _, err := invites.Create(ctx, owner.ID); err != nil {
			t.Fatalf("expected slot freed after expiry, got %v", err)
		}
	})

	t.Run("parallel invite creation enforces 10-link server limit", func(t *testing.T) {
		owner := createUser("par_owner")
		// Pre-create 7 invites, then race 10 concurrent creates -> exactly 3 must succeed
		for i := 0; i < 7; i++ {
			if _, err := invites.Create(ctx, owner.ID); err != nil {
				t.Fatalf("seed create %d: %v", i, err)
			}
		}

		const workers = 10
		start := make(chan struct{})
		var wg sync.WaitGroup
		var succeeded, limitErrs atomic.Int32
		errs := make(chan error, workers)

		for i := 0; i < workers; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				_, err := invites.Create(ctx, owner.ID)
				if err == nil {
					succeeded.Add(1)
				} else if errors.Is(err, ErrInviteLimitReached) {
					limitErrs.Add(1)
				} else {
					errs <- err
				}
			}()
		}
		close(start)
		wg.Wait()
		close(errs)

		for err := range errs {
			t.Fatalf("unexpected concurrent create error: %v", err)
		}
		if succeeded.Load() != 3 || limitErrs.Load() != 7 {
			t.Fatalf("expected 3 succeeded and 7 limit errors, got succeeded=%d limitErrs=%d", succeeded.Load(), limitErrs.Load())
		}

		active, err := invites.ListActive(ctx, owner.ID)
		if err != nil || len(active) != 10 {
			t.Fatalf("expected 10 active invites after parallel race, got %d (%v)", len(active), err)
		}
	})

	t.Run("parallel redemption allows only one user and creates one friendship + notification", func(t *testing.T) {
		owner := createUser("race_owner")
		created, err := invites.Create(ctx, owner.ID)
		if err != nil {
			t.Fatal(err)
		}

		const contenders = 8
		usersList := make([]models.User, contenders)
		for i := 0; i < contenders; i++ {
			usersList[i] = createUser(fmt.Sprintf("contender_%d", i))
		}

		start := make(chan struct{})
		var wg sync.WaitGroup
		var wins, alreadyUsed atomic.Int32
		errs := make(chan error, contenders)

		for i := 0; i < contenders; i++ {
			u := usersList[i]
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				res, err := invites.Redeem(ctx, u.ID, created.Token, "key-"+u.ID)
				if err == nil && res.CreatedNow {
					wins.Add(1)
				} else if errors.Is(err, ErrInviteAlreadyUsed) {
					alreadyUsed.Add(1)
				} else {
					errs <- fmt.Errorf("user %s err=%v res=%+v", u.ID, err, res)
				}
			}()
		}
		close(start)
		wg.Wait()
		close(errs)

		for err := range errs {
			t.Fatalf("unexpected concurrent redeem error: %v", err)
		}
		if wins.Load() != 1 || alreadyUsed.Load() != contenders-1 {
			t.Fatalf("expected 1 win and %d ErrInviteAlreadyUsed, got wins=%d alreadyUsed=%d", contenders-1, wins.Load(), alreadyUsed.Load())
		}

		var friendshipCount, notifCount int
		_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM friendships WHERE addressee_id = $1`, owner.ID).Scan(&friendshipCount)
		_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND type = 'friend_request'`, owner.ID).Scan(&notifCount)
		if friendshipCount != 1 || notifCount != 1 {
			t.Fatalf("expected 1 friendship and 1 notification, got friendships=%d notifs=%d", friendshipCount, notifCount)
		}
	})

	t.Run("concurrent revoke vs redeem is mutually exclusive", func(t *testing.T) {
		for round := 0; round < 10; round++ {
			owner := createUser(fmt.Sprintf("rv_owner_%d", round))
			guest := createUser(fmt.Sprintf("rv_guest_%d", round))
			created, err := invites.Create(ctx, owner.ID)
			if err != nil {
				t.Fatal(err)
			}

			start := make(chan struct{})
			var wg sync.WaitGroup
			var revokeErr, redeemErr error
			var redeemRes models.RedeemFriendInviteResult

			wg.Add(2)
			go func() {
				defer wg.Done()
				<-start
				revokeErr = invites.Revoke(ctx, owner.ID, created.Invite.ID)
			}()
			go func() {
				defer wg.Done()
				<-start
				redeemRes, redeemErr = invites.Redeem(ctx, guest.ID, created.Token, "race-revoke")
			}()
			close(start)
			wg.Wait()

			revokeWon := revokeErr == nil && errors.Is(redeemErr, ErrInviteRevoked)
			redeemWon := redeemErr == nil && redeemRes.CreatedNow && errors.Is(revokeErr, ErrInviteNotFoundOrInactive)
			if !revokeWon && !redeemWon {
				t.Fatalf("round %d violated mutual exclusion: revokeErr=%v redeemErr=%v redeemRes=%+v", round, revokeErr, redeemErr, redeemRes)
			}

			var friendshipCount int
			_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM friendships WHERE addressee_id = $1 AND requester_id = $2`, owner.ID, guest.ID).Scan(&friendshipCount)
			if revokeWon && friendshipCount != 0 {
				t.Fatalf("round %d: revoke won but friendship exists", round)
			}
			if redeemWon && friendshipCount != 1 {
				t.Fatalf("round %d: redeem won but friendship count=%d", round, friendshipCount)
			}
		}
	})

	t.Run("idempotent retry after network failure returns first result without duplicate request or notification", func(t *testing.T) {
		owner := createUser("idem_owner")
		guest := createUser("idem_guest")
		created, err := invites.Create(ctx, owner.ID)
		if err != nil {
			t.Fatal(err)
		}

		res1, err := invites.Redeem(ctx, guest.ID, created.Token, "retry-key-1")
		if err != nil || !res1.CreatedNow {
			t.Fatalf("first redeem failed: res=%+v err=%v", res1, err)
		}

		// Retry with same idempotency key returns identical friendship and CreatedNow=false
		res2, err := invites.Redeem(ctx, guest.ID, created.Token, "retry-key-1")
		if err != nil || res2.CreatedNow || res2.Friendship.ID != res1.Friendship.ID {
			t.Fatalf("idempotent retry mismatch: res1=%+v res2=%+v err=%v", res1, res2, err)
		}

		// Different idempotency key cannot reuse an already-redeemed invite
		if _, err := invites.Redeem(ctx, guest.ID, created.Token, "different-key-2"); !errors.Is(err, ErrInviteAlreadyUsed) {
			t.Fatalf("expected ErrInviteAlreadyUsed for different key, got %v", err)
		}

		var notifCount int
		_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND actor_id = $2 AND type = 'friend_request'`, owner.ID, guest.ID).Scan(&notifCount)
		if notifCount != 1 {
			t.Fatalf("expected exactly 1 notification after retry, got %d", notifCount)
		}
	})

	t.Run("self invite, relationship states, blocks, decline/re-request, and entry visibility", func(t *testing.T) {
		owner := createUser("rel_owner")
		guest := createUser("rel_guest")
		third := createUser("rel_third")

		// Seed entries before friendship: 1 public and 1 with custom visibility
		isFalse := false
		_, _, _, err := entries.Save(ctx, owner.ID, "2026-11-01", 4, []string{"Calm"}, "Public post", nil, nil, nil, &isFalse, nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		// Add friend 'third' so owner can create an entry with custom visibility override
		reqThird, err := friends.Request(ctx, owner.ID, third.ID)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := friends.Respond(ctx, reqThird.ID, third.ID, "accepted"); err != nil {
			t.Fatal(err)
		}
		_, _, _, err = entries.Save(ctx, owner.ID, "2026-11-02", 5, []string{"Secret"}, "Custom visibility post", nil, nil, nil, &isFalse, nil, []models.EntryFriendOverride{
			{FriendID: third.ID, IsHidden: false},
		})
		if err != nil {
			t.Fatal(err)
		}

		invite1, err := invites.Create(ctx, owner.ID)
		if err != nil {
			t.Fatal(err)
		}

		avatarPath := "/avatars/avatar1.jpg"
		if _, err := users.UpdateProfile(ctx, owner.ID, nil, &avatarPath); err != nil {
			t.Fatalf("set owner avatar: %v", err)
		}

		// Self invite check leaves link active and still returns owner profile for avatar rendering
		insSelf, err := invites.Inspect(ctx, owner.ID, invite1.Token)
		if err != nil || insSelf.Status != "self" || insSelf.Owner == nil || insSelf.Owner.ID != owner.ID || insSelf.Owner.AvatarURL == nil || *insSelf.Owner.AvatarURL != avatarPath {
			t.Fatalf("expected self inspect with owner+avatar, got %+v (%v)", insSelf, err)
		}
		if _, err := invites.Redeem(ctx, owner.ID, invite1.Token, "self-key"); !errors.Is(err, ErrCannotInviteSelf) {
			t.Fatalf("expected ErrCannotInviteSelf, got %v", err)
		}

		// Inspect before redeeming does NOT consume invite
		ins1, err := invites.Inspect(ctx, guest.ID, invite1.Token)
		if err != nil || ins1.Status != "can_request" || ins1.Owner == nil || ins1.Owner.ID != owner.ID {
			t.Fatalf("expected can_request with owner, got %+v (%v)", ins1, err)
		}
		// Before acceptance, guest cannot view owner's entries
		if ok, err := entries.CanViewFriend(ctx, guest.ID, owner.ID); err != nil || ok {
			t.Fatalf("guest must not see entries before acceptance (ok=%v err=%v)", ok, err)
		}

		// If owner previously sent incoming request to guest -> incoming_request_exists, link stays active
		incoming, err := friends.Request(ctx, owner.ID, guest.ID)
		if err != nil {
			t.Fatal(err)
		}
		insIncoming, err := invites.Inspect(ctx, guest.ID, invite1.Token)
		if err != nil || insIncoming.Status != "incoming_request_exists" {
			t.Fatalf("expected incoming_request_exists, got %+v (%v)", insIncoming, err)
		}
		if _, err := invites.Redeem(ctx, guest.ID, invite1.Token, "inc-key"); !errors.Is(err, ErrIncomingFriendRequestExists) {
			t.Fatalf("expected ErrIncomingFriendRequestExists, got %v", err)
		}
		// Cancel owner's outgoing request so we can test guest's existing outgoing request
		if err := friends.CancelRequest(ctx, owner.ID, guest.ID); err != nil {
			t.Fatal(err)
		}
		_ = incoming

		// Guest sends normal request -> request_already_sent, link stays active
		if _, err := friends.Request(ctx, guest.ID, owner.ID); err != nil {
			t.Fatal(err)
		}
		insSent, err := invites.Inspect(ctx, guest.ID, invite1.Token)
		if err != nil || insSent.Status != "request_already_sent" {
			t.Fatalf("expected request_already_sent, got %+v (%v)", insSent, err)
		}
		if _, err := invites.Redeem(ctx, guest.ID, invite1.Token, "sent-key"); !errors.Is(err, ErrFriendRequestAlreadySent) {
			t.Fatalf("expected ErrFriendRequestAlreadySent, got %v", err)
		}

		// Owner declines guest's request -> after decline, guest CAN use active invite1!
		pendingList, err := friends.Pending(ctx, owner.ID)
		if err != nil || len(pendingList) != 1 || pendingList[0].FriendshipID == nil {
			t.Fatalf("expected 1 pending request, got %+v (%v)", pendingList, err)
		}
		if _, err := friends.Respond(ctx, *pendingList[0].FriendshipID, owner.ID, "declined"); err != nil {
			t.Fatal(err)
		}
		insAfterDecline, err := invites.Inspect(ctx, guest.ID, invite1.Token)
		if err != nil || insAfterDecline.Status != "can_request" {
			t.Fatalf("expected can_request after previous decline, got %+v (%v)", insAfterDecline, err)
		}
		redeemedAfterDecline, err := invites.Redeem(ctx, guest.ID, invite1.Token, "after-decline-key")
		if err != nil || !redeemedAfterDecline.CreatedNow || redeemedAfterDecline.Friendship.Status != "pending" {
			t.Fatalf("expected new pending request after decline, got %+v (%v)", redeemedAfterDecline, err)
		}

		// Owner declines the invite-created request -> invite1 stays used!
		if _, err := friends.Respond(ctx, redeemedAfterDecline.Friendship.ID, owner.ID, "declined"); err != nil {
			t.Fatal(err)
		}
		insUsed, err := invites.Inspect(ctx, guest.ID, invite1.Token)
		if err != nil || insUsed.Status != "used" {
			t.Fatalf("expected invite1 to stay used after owner declined, got %+v (%v)", insUsed, err)
		}
		if _, err := invites.Redeem(ctx, guest.ID, invite1.Token, "reuse-after-decline"); !errors.Is(err, ErrInviteAlreadyUsed) {
			t.Fatalf("used invite must stay redeemed, got %v", err)
		}

		// New invite2 -> guest sends request -> owner accepts -> public entry visible, custom entry hidden!
		invite2, err := invites.Create(ctx, owner.ID)
		if err != nil {
			t.Fatal(err)
		}
		redeem2, err := invites.Redeem(ctx, guest.ID, invite2.Token, "invite2-key")
		if err != nil || !redeem2.CreatedNow {
			t.Fatalf("redeem2: %v", err)
		}
		if _, err := friends.Respond(ctx, redeem2.Friendship.ID, owner.ID, "accepted"); err != nil {
			t.Fatal(err)
		}
		visible, err := entries.VisibleByMonth(ctx, owner.ID, guest.ID, "2026-11", "2026-12")
		if err != nil {
			t.Fatal(err)
		}
		if len(visible) != 1 || visible[0].Date != "2026-11-01" {
			t.Fatalf("expected only public 2026-11-01 entry visible (custom entry isolated), got %+v", visible)
		}

		// Already friends -> new invite3 shows already_friends and stays active
		invite3, err := invites.Create(ctx, owner.ID)
		if err != nil {
			t.Fatal(err)
		}
		insFriends, err := invites.Inspect(ctx, guest.ID, invite3.Token)
		if err != nil || insFriends.Status != "already_friends" {
			t.Fatalf("expected already_friends, got %+v (%v)", insFriends, err)
		}
		if _, err := invites.Redeem(ctx, guest.ID, invite3.Token, "already-friends-key"); !errors.Is(err, ErrAlreadyFriends) {
			t.Fatalf("expected ErrAlreadyFriends, got %v", err)
		}
		// Confirm invite3 is still active
		if _, err := invites.CopyToken(ctx, owner.ID, invite3.Invite.ID); err != nil {
			t.Fatalf("invite3 should remain active after already_friends check: %v", err)
		}

		// Blocks in both directions: block guest -> invite3 unavailable without owner info
		if err := blocks.Block(ctx, owner.ID, guest.ID); err != nil {
			t.Fatal(err)
		}
		insBlocked, err := invites.Inspect(ctx, guest.ID, invite3.Token)
		if err != nil || insBlocked.Status != "unavailable" || insBlocked.Owner != nil {
			t.Fatalf("expected unavailable without owner on block, got %+v (%v)", insBlocked, err)
		}
		if _, err := invites.Redeem(ctx, guest.ID, invite3.Token, "blocked-key"); !errors.Is(err, ErrInviteUnavailable) {
			t.Fatalf("expected ErrInviteUnavailable on block, got %v", err)
		}
		if err := blocks.Unblock(ctx, owner.ID, guest.ID); err != nil {
			t.Fatal(err)
		}
		// Reverse block (guest blocks owner)
		if err := blocks.Block(ctx, guest.ID, owner.ID); err != nil {
			t.Fatal(err)
		}
		insRevBlocked, err := invites.Inspect(ctx, guest.ID, invite3.Token)
		if err != nil || insRevBlocked.Status != "unavailable" || insRevBlocked.Owner != nil {
			t.Fatalf("expected unavailable on reverse block, got %+v (%v)", insRevBlocked, err)
		}
		if _, err := invites.Redeem(ctx, guest.ID, invite3.Token, "rev-blocked-key"); !errors.Is(err, ErrInviteUnavailable) {
			t.Fatalf("expected ErrInviteUnavailable on reverse block, got %v", err)
		}

		// Ensure invite3 remained active across all block/already_friends checks!
		if _, err := invites.CopyToken(ctx, owner.ID, invite3.Invite.ID); err != nil {
			t.Fatalf("invite3 should still be active, got %v", err)
		}
		// Verify nonexistent invite returns unavailable and PgErrNoRows doesn't leak
		if insMissing, err := invites.Inspect(ctx, guest.ID, "nonexistentInviteToken123456"); err != nil || insMissing.Status != "unavailable" {
			t.Fatalf("expected unavailable for missing token, got %+v (%v)", insMissing, err)
		}
		if err := blocks.Unblock(ctx, guest.ID, owner.ID); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			t.Fatal(err)
		}
	})
}
