package handlers

import (
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"moodshare/internal/models"
	"moodshare/internal/repository"
	"moodshare/internal/storage"
	"moodshare/internal/wrapped"

	"github.com/gin-gonic/gin"
)

type Wrapped struct {
	Entries       repository.Entries
	Storage       storage.S3
	AllowMockDate bool
}

type WrappedFeature struct {
	Enabled     bool `json:"enabled"`
	PromoActive bool `json:"promo_active"`
	ActiveYear  int  `json:"active_year"`
}

var wrapped2026OpensAt = time.Date(2026, time.December, 10, 3, 0, 0, 0, time.UTC) // 06:00 Moscow time

func wrappedFeature(now time.Time) WrappedFeature {
	year := now.Year()
	if year < wrapped.MinYear {
		return WrappedFeature{}
	}
	if override, err := strconv.ParseBool(strings.TrimSpace(os.Getenv("WRAPPED_OVERRIDE"))); err == nil {
		if !override {
			return WrappedFeature{}
		}
		return WrappedFeature{Enabled: true, PromoActive: true, ActiveYear: year}
	}
	if now.Before(wrapped2026OpensAt) {
		return WrappedFeature{}
	}
	feature := WrappedFeature{Enabled: true, ActiveYear: year - 1}
	switch {
	case now.Month() == time.December:
		feature.PromoActive, feature.ActiveYear = true, year
	case now.Month() == time.January && now.Day() <= 15:
		feature.PromoActive = true
	}
	return feature
}

func wrappedLocation(c *gin.Context) (*time.Location, error) {
	zone := strings.TrimSpace(c.GetHeader("X-Time-Zone"))
	if zone == "" {
		return time.UTC, nil
	}
	if zone == "Local" {
		return nil, errors.New("expected an IANA time zone")
	}
	return time.LoadLocation(zone)
}

func wrappedRequestTime(c *gin.Context, loc *time.Location, allowMockDate bool) time.Time {
	if allowMockDate {
		if date, err := time.ParseInLocation(time.DateOnly, c.GetHeader("X-Mock-Date"), loc); err == nil {
			return date
		}
		return ParseRequestTime(c, true).In(loc)
	}
	return time.Now().In(loc)
}

func (h Wrapped) Get(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	userID := c.GetString("userID")
	if userID == "" {
		c.AbortWithStatus(http.StatusUnauthorized)
		return
	}
	loc, err := wrappedLocation(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid time zone"})
		return
	}
	now := wrappedRequestTime(c, loc, h.AllowMockDate)
	feature := wrappedFeature(now)
	if !feature.Enabled {
		c.JSON(http.StatusNotFound, gin.H{"error": "wrapped unavailable"})
		return
	}
	year := feature.ActiveYear
	if value, present := c.GetQuery("year"); present {
		year, err = strconv.Atoi(value)
	}
	if err != nil || year < wrapped.MinYear || year > now.Year() {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid year"})
		return
	}
	if year > feature.ActiveYear {
		c.JSON(http.StatusNotFound, gin.H{"error": "wrapped unavailable for this year"})
		return
	}
	compareYear := 0
	if value, present := c.GetQuery("compare_year"); present {
		compareYear, err = strconv.Atoi(value)
		if err != nil || compareYear < wrapped.MinYear || compareYear >= year {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid comparison year"})
			return
		}
	}
	if h.Entries.Pool == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "database unavailable"})
		return
	}
	data, err := h.Entries.GetWrapped(c.Request.Context(), userID, year, feature.ActiveYear, compareYear, loc)
	if err != nil {
		log.Printf("[ERROR] Wrapped.Get (user=%s, year=%d): %v", userID, year, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load wrapped"})
		return
	}
	response := wrapped.Build(data)
	if response.IntroDay != nil {
		response.IntroDay.PhotoURL = h.Storage.ResolveAccessURL(response.IntroDay.PhotoURL, userID)
	}
	for i := range response.PhotoMemories.Items {
		response.PhotoMemories.Items[i].PhotoURL = h.Storage.ResolveAccessURL(response.PhotoMemories.Items[i].PhotoURL, userID)
	}
	resolvedFriends := make(map[*models.WrappedFriend]struct{}, 4)
	for _, friend := range []*models.WrappedFriend{
		response.Social.TopSupporter,
		response.Social.TopCommenter,
		response.Social.SteadyAnchor,
		response.Social.TopRecipient,
	} {
		if friend == nil {
			continue
		}
		if _, seen := resolvedFriends[friend]; seen {
			continue
		}
		resolvedFriends[friend] = struct{}{}
		friend.AvatarURL = h.Storage.ResolveAvatarURL(friend.AvatarURL, friend.ID)
	}
	c.JSON(http.StatusOK, response)
}
