package handlers

import (
	"log"
	"net/http"
	"strings"

	"moodshare/internal/repository"

	"github.com/gin-gonic/gin"
)

type Stats struct {
	Entries repository.Entries
}

func (h Stats) Get(c *gin.Context) {
	if h.Entries.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}

	period := strings.ToLower(strings.TrimSpace(c.Query("period")))
	if period != "week" && period != "year" && period != "all" {
		period = "month"
	}

	timeZone := c.GetHeader("X-Time-Zone")
	scope := c.Query("scope")
	if scope != "" && scope != "summary" && scope != "series" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "scope must be summary or series"})
		return
	}

	stats, err := h.Entries.GetStats(c.Request.Context(), c.GetString("userID"), period, timeZone, scope)
	if err != nil {
		log.Printf("[ERROR] Stats.Get (user=%s, period=%s): %v", c.GetString("userID"), period, err)
		_ = c.Error(err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load stats"})
		return
	}

	c.JSON(http.StatusOK, stats)
}

func (h Stats) Tag(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	userID := c.GetString("userID")
	if userID == "" {
		c.AbortWithStatus(http.StatusUnauthorized)
		return
	}
	tag, from, to := c.Query("tag"), c.Query("from"), c.Query("to")
	if strings.TrimSpace(tag) == "" || from == "" || to == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "tag, from and to are required"})
		return
	}
	if _, err := validateSearchFilters("", tag, "", from, to); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Entries.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}
	stats, err := h.Entries.GetTagStats(c.Request.Context(), userID, tag, from, to)
	if err != nil {
		// Database errors may contain filter values.
		log.Printf("[ERROR] Stats.Tag: query failed for user %s", userID)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load tag stats"})
		return
	}
	c.JSON(http.StatusOK, stats)
}
