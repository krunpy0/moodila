package middleware

import (
	"bytes"
	"log"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/getsentry/sentry-go"
	"github.com/gin-gonic/gin"
)

func TestSanitizeSensitiveTextAndSentry(t *testing.T) {
	secret := "superSecretInviteToken1234567890"
	if got := SanitizeSensitiveText("https://moodila.app/invite/" + secret + "?lang=ru"); strings.Contains(got, secret) {
		t.Fatalf("invite path token leaked: %s", got)
	}
	if got := SanitizeSensitiveText("https://moodila.app/login?token=" + secret); strings.Contains(got, secret) {
		t.Fatalf("query token leaked: %s", got)
	}

	ev := &sentry.Event{
		Message:     "failed at /invite/" + secret,
		Transaction: "GET /invite/" + secret,
		Request: &sentry.Request{
			URL:         "https://moodila.app/invite/" + secret,
			QueryString: "token=" + secret,
			Cookies:     "access_token=abc",
			Data:        `{"token":"` + secret + `"}`,
			Headers: map[string]string{
				"Cookie":       "access_token=abc",
				"X-CSRF-Token": "csrf123",
				"Referer":      "https://moodila.app/invite/" + secret,
			},
		},
		Breadcrumbs: []*sentry.Breadcrumb{
			{
				Message: "navigated to /invite/" + secret,
				Data: map[string]any{
					"to":    "/invite/" + secret,
					"token": secret,
				},
			},
		},
		Exception: []sentry.Exception{
			{Value: "error at /invite/" + secret},
		},
	}

	sanitized := SanitizeSentryEvent(ev)
	if strings.Contains(sanitized.Message, secret) ||
		strings.Contains(sanitized.Transaction, secret) ||
		strings.Contains(sanitized.Request.URL, secret) ||
		strings.Contains(sanitized.Request.QueryString, secret) ||
		strings.Contains(sanitized.Request.Data, secret) ||
		strings.Contains(sanitized.Request.Headers["Referer"], secret) ||
		sanitized.Request.Cookies != "" ||
		sanitized.Request.Headers["Cookie"] != "[REDACTED]" ||
		sanitized.Request.Headers["X-CSRF-Token"] != "[REDACTED]" ||
		strings.Contains(sanitized.Exception[0].Value, secret) ||
		strings.Contains(sanitized.Breadcrumbs[0].Message, secret) ||
		sanitized.Breadcrumbs[0].Data["token"] != "[REDACTED]" ||
		strings.Contains(sanitized.Breadcrumbs[0].Data["to"].(string), secret) {
		t.Fatalf("sentry event retained sensitive data: %+v", sanitized)
	}
}

func TestLoggerMiddlewareRedactsInviteToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var buf bytes.Buffer
	origWriter := log.Writer()
	log.SetOutput(&buf)
	defer log.SetOutput(origWriter)

	r := gin.New()
	r.Use(Logger)
	r.GET("/invite/:token", func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	secret := "VerySecretInviteTokenValue987654"
	req := httptest.NewRequest(http.MethodGet, "/invite/"+secret+"?token="+secret, nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	logged := buf.String()
	if strings.Contains(logged, secret) {
		t.Fatalf("logger output contained invite token: %s", logged)
	}
	if !strings.Contains(logged, "/invite/[REDACTED]") {
		t.Fatalf("expected sanitized path in log, got: %s", logged)
	}
}
