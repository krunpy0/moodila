package handlers

import (
	"log"
	"net/http"
	"strconv"

	"moodshare/internal/models"
	"moodshare/internal/repository"
	"moodshare/internal/storage"

	"github.com/gin-gonic/gin"
)

type Notifications struct {
	Notifications repository.Notifications
	Settings      repository.NotificationSettings
	Storage       storage.S3
}

type markReadInput struct {
	IDs      []string `json:"ids"`
	EntryIDs []string `json:"entry_ids"`
}

func (h Notifications) List(c *gin.Context) {
	if !h.available(c) {
		return
	}
	limitStr := c.Query("limit")
	limit := 30
	if limitStr != "" {
		if val, err := strconv.Atoi(limitStr); err == nil && val > 0 {
			limit = val
		}
	}
	if limit > 50 {
		limit = 50
	}

	list, err := h.Notifications.List(c.Request.Context(), c.GetString("userID"), limit)
	if err != nil {
		log.Printf("[ERROR] Notifications.List (user=%s): %v", c.GetString("userID"), err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load notifications"})
		return
	}
	for i := range list {
		list[i].ActorAvatarURL = h.Storage.ResolveAvatarURL(list[i].ActorAvatarURL, list[i].ActorID)
	}
	c.JSON(http.StatusOK, list)
}

func (h Notifications) UnreadCount(c *gin.Context) {
	if !h.available(c) {
		return
	}
	count, err := h.Notifications.UnreadCount(c.Request.Context(), c.GetString("userID"))
	if err != nil {
		log.Printf("[ERROR] Notifications.UnreadCount (user=%s): %v", c.GetString("userID"), err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not count unread notifications"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"unread_count": count})
}

func (h Notifications) MarkRead(c *gin.Context) {
	if !h.available(c) {
		return
	}
	var input markReadInput
	_ = c.ShouldBindJSON(&input)

	// Case 1: Mark by visible feed entry IDs
	if len(input.EntryIDs) > 0 {
		if len(input.EntryIDs) > 100 {
			input.EntryIDs = input.EntryIDs[:100]
		}
		for _, id := range input.EntryIDs {
			if !validUUID(id) {
				c.JSON(http.StatusBadRequest, gin.H{"error": "invalid entry ID format"})
				return
			}
		}

		markedIDs, err := h.Notifications.MarkEntriesAsRead(c.Request.Context(), c.GetString("userID"), input.EntryIDs)
		if err != nil {
			log.Printf("[ERROR] Notifications.MarkRead by entries (user=%s): %v", c.GetString("userID"), err)
			_ = c.Error(err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not mark notifications as read"})
			return
		}
		if markedIDs == nil {
			markedIDs = []string{}
		}
		c.JSON(http.StatusOK, gin.H{
			"message":      "marked as read",
			"marked_count": len(markedIDs),
			"marked_ids":   markedIDs,
		})
		return
	}

	// Case 2: Mark by notification IDs (or mark all if empty)
	for _, id := range input.IDs {
		if !validUUID(id) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid notification ID format"})
			return
		}
	}

	markedIDs, err := h.Notifications.MarkAsRead(c.Request.Context(), c.GetString("userID"), input.IDs)
	if err != nil {
		log.Printf("[ERROR] Notifications.MarkRead (user=%s): %v", c.GetString("userID"), err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not mark notifications as read"})
		return
	}
	if markedIDs == nil {
		markedIDs = []string{}
	}
	c.JSON(http.StatusOK, gin.H{
		"message":      "marked as read",
		"marked_count": len(markedIDs),
		"marked_ids":   markedIDs,
	})
}


func (h Notifications) GetSettings(c *gin.Context) {
	if !h.available(c) {
		return
	}
	settings, err := h.Settings.GetByUserID(c.Request.Context(), c.GetString("userID"))
	if err != nil {
		log.Printf("[ERROR] Notifications.GetSettings (user=%s): %v", c.GetString("userID"), err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load notification settings"})
		return
	}
	c.JSON(http.StatusOK, settings)
}

func (h Notifications) UpdateSettings(c *gin.Context) {
	if !h.available(c) {
		return
	}
	var input models.NotificationSettingsInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid notification settings payload"})
		return
	}

	settings, err := h.Settings.Update(c.Request.Context(), c.GetString("userID"), input)
	if err != nil {
		log.Printf("[ERROR] Notifications.UpdateSettings (user=%s): %v", c.GetString("userID"), err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update notification settings"})
		return
	}
	c.JSON(http.StatusOK, settings)
}

func (h Notifications) available(c *gin.Context) bool {
	if h.Notifications.Pool != nil || h.Settings.Pool != nil {
		return true
	}
	c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
	return false
}
