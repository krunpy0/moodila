// Package middleware provides cross-cutting Gin middleware.
package middleware

import (
	"log"
	"regexp"
	"strings"
	"time"

	"github.com/getsentry/sentry-go"
	"github.com/gin-gonic/gin"
)

var (
	invitePathTokenPattern = regexp.MustCompile(`(/invite/)([^/?#\s]+)`)
	privateQueryPattern    = regexp.MustCompile(`(^|[?&])((?:token|invite_token|q|tag)=)([^&\s#]+)`)
)

// SanitizeSensitiveText redacts invite tokens and diary filters from log/Sentry strings.
func SanitizeSensitiveText(raw string) string {
	if raw == "" {
		return ""
	}
	sanitized := invitePathTokenPattern.ReplaceAllString(raw, "${1}[REDACTED]")
	sanitized = privateQueryPattern.ReplaceAllString(sanitized, "${1}${2}[REDACTED]")
	return sanitized
}

// SanitizeSentryEvent strips sensitive tokens, cookies, and invite payloads before Sentry upload.
func SanitizeSentryEvent(event *sentry.Event) *sentry.Event {
	if event == nil {
		return nil
	}
	event.Transaction = SanitizeSensitiveText(event.Transaction)
	event.Message = SanitizeSensitiveText(event.Message)

	if event.Request != nil {
		event.Request.URL = SanitizeSensitiveText(event.Request.URL)
		event.Request.QueryString = SanitizeSensitiveText(event.Request.QueryString)
		event.Request.Cookies = ""
		if strings.Contains(event.Request.URL, "/friends/invites") || strings.Contains(event.Request.Data, "token") {
			event.Request.Data = ""
		}
		for k, v := range event.Request.Headers {
			lower := strings.ToLower(k)
			if lower == "cookie" || lower == "authorization" || lower == "x-csrf-token" {
				event.Request.Headers[k] = "[REDACTED]"
			} else {
				event.Request.Headers[k] = SanitizeSensitiveText(v)
			}
		}
	}

	for k, v := range event.Tags {
		event.Tags[k] = SanitizeSensitiveText(v)
	}
	for i := range event.Exception {
		event.Exception[i].Value = SanitizeSensitiveText(event.Exception[i].Value)
	}
	for _, b := range event.Breadcrumbs {
		SanitizeSentryBreadcrumb(b)
	}
	return event
}

// SanitizeSentryBreadcrumb redacts invite tokens from Sentry breadcrumbs.
func SanitizeSentryBreadcrumb(b *sentry.Breadcrumb) *sentry.Breadcrumb {
	if b == nil {
		return nil
	}
	b.Message = SanitizeSensitiveText(b.Message)
	for k, v := range b.Data {
		if s, ok := v.(string); ok {
			if strings.EqualFold(k, "token") || strings.EqualFold(k, "invite_token") {
				b.Data[k] = "[REDACTED]"
			} else {
				b.Data[k] = SanitizeSensitiveText(s)
			}
		}
	}
	return b
}

// CORS allows the configured frontend origins (comma-separated) and answers preflight requests.
func CORS(allowedOriginsStr string) gin.HandlerFunc {
	origins := strings.Split(allowedOriginsStr, ",")
	allowedOrigins := make(map[string]bool)
	for _, o := range origins {
		trimmed := strings.TrimSpace(o)
		if trimmed != "" {
			allowedOrigins[trimmed] = true
		}
	}

	return func(c *gin.Context) {
		reqOrigin := c.Request.Header.Get("Origin")
		if reqOrigin != "" && allowedOrigins[reqOrigin] {
			c.Header("Access-Control-Allow-Origin", reqOrigin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Vary", "Origin")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Time-Zone, X-CSRF-Token, X-Mock-Date")
			c.Header("Access-Control-Expose-Headers", "Content-Type, Authorization, X-Time-Zone, X-CSRF-Token")
		}

		if c.Request.Method == "OPTIONS" {
			if reqOrigin != "" && !allowedOrigins[reqOrigin] {
				c.AbortWithStatus(403)
				return
			}
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	}
}

// Logger logs method, path, status code, duration, user, and any errors for each request.
func Logger(c *gin.Context) {
	start := time.Now()
	path := c.Request.URL.Path
	rawQuery := c.Request.URL.RawQuery
	if rawQuery != "" {
		path = path + "?" + rawQuery
	}
	safePath := SanitizeSensitiveText(path)

	c.Next()

	duration := time.Since(start)
	status := c.Writer.Status()
	userID := c.GetString("userID")
	userTag := ""
	if userID != "" {
		userTag = " [user=" + userID + "]"
	}

	errs := SanitizeSensitiveText(c.Errors.String())

	if status >= 500 {
		log.Printf("[HTTP 500 ERROR]%s %s %s -> %d in %s | client=%s | %s", userTag, c.Request.Method, safePath, status, duration, c.ClientIP(), errs)
	} else if status >= 400 {
		log.Printf("[HTTP %d WARN]%s %s %s -> %d in %s | client=%s | %s", status, userTag, c.Request.Method, safePath, status, duration, c.ClientIP(), errs)
	} else {
		log.Printf("[HTTP %d]%s %s %s -> %d in %s", status, userTag, c.Request.Method, safePath, status, duration)
	}
}
