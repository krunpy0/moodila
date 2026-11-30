package handlers

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"moodshare/internal/models"
	"moodshare/internal/repository"
	"moodshare/internal/storage"

	"github.com/gin-gonic/gin"
)

type FriendInvites struct {
	Invites       repository.FriendInvites
	Notifications repository.Notifications
	Storage       storage.S3
}

type inviteTokenInput struct {
	Token          string `json:"token"`
	IdempotencyKey string `json:"idempotency_key"`
}

func setNoCacheInviteHeaders(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store, no-cache, must-revalidate")
	c.Header("Pragma", "no-cache")
	c.Header("Expires", "0")
	c.Header("Referrer-Policy", "no-referrer")
}

func (h FriendInvites) available(c *gin.Context) bool {
	if h.Invites.Pool != nil {
		return true
	}
	c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
	return false
}

func (h FriendInvites) List(c *gin.Context) {
	setNoCacheInviteHeaders(c)
	if !h.available(c) {
		return
	}
	userID := c.GetString("userID")
	invites, err := h.Invites.ListActive(c.Request.Context(), userID)
	if err != nil {
		log.Printf("[ERROR] FriendInvites.List (user=%s): %v", userID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load invite links"})
		return
	}
	c.JSON(http.StatusOK, invites)
}

func (h FriendInvites) Create(c *gin.Context) {
	setNoCacheInviteHeaders(c)
	if !h.available(c) {
		return
	}
	userID := c.GetString("userID")
	created, err := h.Invites.Create(c.Request.Context(), userID)
	if errors.Is(err, repository.ErrInviteLimitReached) {
		c.JSON(http.StatusConflict, gin.H{
			"error": "active invite link limit reached",
			"code":  "invite_limit_reached",
		})
		return
	}
	if errors.Is(err, repository.ErrUserNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	if err != nil {
		log.Printf("[ERROR] FriendInvites.Create (user=%s): %v", userID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create invite link"})
		return
	}
	c.JSON(http.StatusCreated, created)
}

func (h FriendInvites) Copy(c *gin.Context) {
	setNoCacheInviteHeaders(c)
	if !h.available(c) {
		return
	}
	inviteID := strings.TrimSpace(c.Param("id"))
	if !validUUID(inviteID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "valid invite id is required"})
		return
	}
	userID := c.GetString("userID")
	rawToken, err := h.Invites.CopyToken(c.Request.Context(), userID, inviteID)
	if errors.Is(err, repository.ErrInviteNotFoundOrInactive) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "invite link not found or inactive",
			"code":  "invite_unavailable",
		})
		return
	}
	if err != nil {
		log.Printf("[ERROR] FriendInvites.Copy (user=%s, invite=%s): %v", userID, inviteID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not copy invite link"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"token": rawToken})
}

func (h FriendInvites) Revoke(c *gin.Context) {
	setNoCacheInviteHeaders(c)
	if !h.available(c) {
		return
	}
	inviteID := strings.TrimSpace(c.Param("id"))
	if !validUUID(inviteID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "valid invite id is required"})
		return
	}
	userID := c.GetString("userID")
	err := h.Invites.Revoke(c.Request.Context(), userID, inviteID)
	if errors.Is(err, repository.ErrInviteNotFoundOrInactive) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "invite link not found or inactive",
			"code":  "invite_unavailable",
		})
		return
	}
	if err != nil {
		log.Printf("[ERROR] FriendInvites.Revoke (user=%s, invite=%s): %v", userID, inviteID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not revoke invite link"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "invite link revoked"})
}

func (h FriendInvites) Inspect(c *gin.Context) {
	setNoCacheInviteHeaders(c)
	if !h.available(c) {
		return
	}
	var input inviteTokenInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}
	token := strings.TrimSpace(input.Token)
	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "token is required"})
		return
	}
	userID := c.GetString("userID")
	inspection, err := h.Invites.Inspect(c.Request.Context(), userID, token)
	if err != nil {
		log.Printf("[ERROR] FriendInvites.Inspect (user=%s): %v", userID, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not inspect invite link"})
		return
	}
	if inspection.Owner != nil {
		inspection.Owner.AvatarURL = h.Storage.ResolveAvatarURL(inspection.Owner.AvatarURL, inspection.Owner.ID)
	}
	c.JSON(http.StatusOK, inspection)
}

func (h FriendInvites) Use(c *gin.Context) {
	setNoCacheInviteHeaders(c)
	if !h.available(c) {
		return
	}
	var input inviteTokenInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}
	token := strings.TrimSpace(input.Token)
	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "token is required"})
		return
	}
	idempotencyKey := strings.TrimSpace(input.IdempotencyKey)
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(c.GetHeader("Idempotency-Key"))
	}
	if len(idempotencyKey) > 128 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "idempotency_key is too long"})
		return
	}

	userID := c.GetString("userID")
	res, err := h.Invites.Redeem(c.Request.Context(), userID, token, idempotencyKey)
	if err != nil {
		switch {
		case errors.Is(err, repository.ErrCannotInviteSelf):
			c.JSON(http.StatusBadRequest, gin.H{"error": "cannot use your own invite link", "code": "invite_self"})
		case errors.Is(err, repository.ErrInviteUnavailable), errors.Is(err, repository.ErrUserNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "invite link is invalid or unavailable", "code": "invite_unavailable"})
		case errors.Is(err, repository.ErrInviteExpired):
			c.JSON(http.StatusGone, gin.H{"error": "invite link has expired", "code": "invite_expired"})
		case errors.Is(err, repository.ErrInviteRevoked):
			c.JSON(http.StatusGone, gin.H{"error": "invite link was revoked", "code": "invite_revoked"})
		case errors.Is(err, repository.ErrInviteAlreadyUsed):
			c.JSON(http.StatusConflict, gin.H{"error": "invite link has already been used", "code": "invite_used"})
		case errors.Is(err, repository.ErrAlreadyFriends):
			c.JSON(http.StatusConflict, gin.H{"error": "already friends", "code": "already_friends"})
		case errors.Is(err, repository.ErrFriendRequestAlreadySent):
			c.JSON(http.StatusConflict, gin.H{"error": "friend request already sent", "code": "request_already_sent"})
		case errors.Is(err, repository.ErrIncomingFriendRequestExists):
			c.JSON(http.StatusConflict, gin.H{"error": "incoming friend request already exists", "code": "incoming_request_exists"})
		default:
			log.Printf("[ERROR] FriendInvites.Use (user=%s): %v", userID, err)
			_ = c.Error(err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not process invite link"})
		}
		return
	}

	if res.CreatedNow && h.Notifications.Pool != nil {
		pushCtx, cancel := context.WithTimeout(context.WithoutCancel(c.Request.Context()), 5*time.Second)
		defer cancel()
		h.Notifications.SendPushForNotification(
			pushCtx,
			res.Friendship.AddresseeID,
			res.Friendship.RequesterID,
			"friend_request",
			res.NotificationID,
			&res.Friendship.ID,
			nil,
			true,
		)
	}

	c.JSON(http.StatusOK, struct {
		Friendship models.Friendship `json:"friendship"`
	}{
		Friendship: res.Friendship,
	})
}
