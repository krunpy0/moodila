package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"moodshare/internal/backup"
	"moodshare/internal/config"
	"moodshare/internal/db"
	"moodshare/internal/handlers"
	"moodshare/internal/mailer"
	"moodshare/internal/middleware"
	"moodshare/internal/repository"
	"moodshare/internal/services/push"
	"moodshare/internal/storage"

	"github.com/getsentry/sentry-go"
	sentrygin "github.com/getsentry/sentry-go/gin"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/time/rate"
)

func main() {
	cfg := config.Load()
	if len(cfg.JWTSecret) < 32 {
		log.Fatal("JWT_SECRET must be set and at least 32 bytes")
	}

	// Initialize Sentry monitoring if SENTRY_DSN is configured
	if cfg.SentryDSN != "" {
		err := sentry.Init(sentry.ClientOptions{
			Dsn:              cfg.SentryDSN,
			Environment:      cfg.SentryEnvironment,
			Release:          cfg.SentryRelease,
			TracesSampleRate: cfg.SentryTracesSampleRate,
			AttachStacktrace: true,
			BeforeSend: func(event *sentry.Event, hint *sentry.EventHint) *sentry.Event {
				if hint != nil && hint.OriginalException != nil {
					err := hint.OriginalException
					// Drop context cancellations & client timeouts
					if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
						return nil
					}
					// Drop broken pipe or client connection reset errors
					var sysErr syscall.Errno
					if errors.As(err, &sysErr) && (sysErr == syscall.EPIPE || sysErr == syscall.ECONNRESET) {
						return nil
					}
				}
				return middleware.SanitizeSentryEvent(event)
			},
			BeforeBreadcrumb: func(breadcrumb *sentry.Breadcrumb, hint *sentry.BreadcrumbHint) *sentry.Breadcrumb {
				return middleware.SanitizeSentryBreadcrumb(breadcrumb)
			},
		})
		if err != nil {
			log.Printf("warning: sentry initialization failed: %v", err)
		} else {
			defer sentry.Flush(2 * time.Second)
			log.Println("sentry initialized")
		}
	} else {
		log.Println("sentry disabled (SENTRY_DSN not configured)")
	}

	// Start Google Drive database backup background scheduler (every 3 hours)
	backupCtx, backupCancel := context.WithCancel(context.Background())
	defer backupCancel()
	backup.StartScheduler(backupCtx, backup.Config{
		DatabaseURL:       cfg.DatabaseURL,
		CredentialsJSON:   cfg.GDriveCredentialsJSON,
		CredentialsFile:   cfg.GDriveCredentialsFile,
		OAuthClientID:     cfg.GoogleClientID,
		OAuthClientSecret: cfg.GoogleClientSecret,
		OAuthRefreshToken: cfg.GDriveRefreshToken,
		FolderID:          cfg.GDriveFolderID,
		IntervalHours:     cfg.BackupIntervalHours,
		RetentionDays:     cfg.BackupRetentionDays,
		Enabled:           cfg.EnableAutoBackup,
	})

	// Connect to Postgres. In production, fail fast on missing/unreachable DB
	// or migration errors so the server never serves traffic on a broken schema.
	isProd := strings.EqualFold(cfg.AppEnv, "production")
	var pool *pgxpool.Pool
	if cfg.DatabaseURL == "" {
		if isProd {
			log.Fatal("DATABASE_URL must be set in production")
		}
		log.Println("warning: DATABASE_URL not set — starting without database (set it in backend/.env)")
	} else {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		p, err := db.Connect(ctx, cfg.DatabaseURL)
		cancel()
		if err != nil {
			if isProd {
				log.Fatalf("could not connect to database: %v", err)
			}
			log.Printf("warning: could not connect to database: %v", err)
		} else {
			pool = p
			defer pool.Close()
			log.Println("connected to database")

			mctx, mcancel := context.WithTimeout(context.Background(), 30*time.Second)
			if err := db.Migrate(mctx, pool, nil); err != nil {
				mcancel()
				if isProd {
					log.Fatalf("migrations failed: %v", err)
				}
				log.Printf("warning: migrations failed: %v", err)
			} else {
				mcancel()
				log.Println("migrations up to date")
			}
		}
	}

	router := gin.New()
	if cfg.TrustedProxies != "" {
		proxies := strings.Split(cfg.TrustedProxies, ",")
		var cleaned []string
		for _, p := range proxies {
			if t := strings.TrimSpace(p); t != "" {
				cleaned = append(cleaned, t)
			}
		}
		if err := router.SetTrustedProxies(cleaned); err != nil {
			log.Printf("warning: could not set trusted proxies: %v", err)
		}
	} else {
		_ = router.SetTrustedProxies(nil)
	}

	if cfg.SentryDSN != "" {
		router.Use(sentrygin.New(sentrygin.Options{
			Repanic: true,
		}))
	}
	router.Use(gin.Recovery(), middleware.Logger, middleware.CORS(cfg.CORSOrigin))

	if cfg.DisableRateLimit {
		log.Println("⚠️  RATE LIMITING IS DISABLED (DISABLE_RATE_LIMIT=true) — load testing mode active")
	}

	createLimiter := func(r rate.Limit, burst int, keyFunc middleware.KeyFunc) gin.HandlerFunc {
		if cfg.DisableRateLimit {
			return func(c *gin.Context) {
				c.Next()
			}
		}
		return middleware.RateLimit(r, burst, keyFunc)
	}

	// Tier-based Rate Limiters
	authLimiter := createLimiter(rate.Every(12*time.Second), 5, middleware.IPKey)
	forgotLimiter := createLimiter(rate.Every(60*time.Second), 1, middleware.IPKey)
	deleteConfirmLimiter := createLimiter(rate.Every(10*time.Minute), 3, middleware.IPKey)
	passwordChangeLimiter := createLimiter(rate.Every(60*time.Second), 5, middleware.UserOrIPKey)
	uploadLimiter := createLimiter(rate.Every(4*time.Second), 10, middleware.UserOrIPKey)
	mutationLimiter := createLimiter(rate.Every(2*time.Second), 15, middleware.UserOrIPKey)
	readLimiter := createLimiter(rate.Every(600*time.Millisecond), 30, middleware.UserOrIPKey)
	healthLimiter := createLimiter(rate.Every(200*time.Millisecond), 50, middleware.IPKey)

	mailClient := mailer.New(cfg.ResendAPIKey, cfg.ResendFromEmail, cfg.AppEnv == "development")

	pushSubscriptionsRepo := repository.PushSubscriptions{Pool: pool}
	pushService, err := push.NewService(cfg, pushSubscriptionsRepo)
	if err != nil {
		log.Printf("warning: push service initialization failed: %v", err)
	}

	router.GET("/health", healthLimiter, handlers.Health{Pool: pool}.Get)
	allowMockDate := cfg.AppEnv == "development"
	appFeatures := handlers.AppFeatures{AllowMockDate: allowMockDate}
	router.GET("/app/features", readLimiter, appFeatures.Get)
	router.GET("/features", readLimiter, appFeatures.Get)
	storageS3 := storage.S3{
		Endpoint: cfg.S3Endpoint, Region: cfg.S3Region, Bucket: cfg.S3Bucket,
		AccessKeyID: cfg.S3AccessKeyID, SecretAccessKey: cfg.S3SecretAccessKey,
		SessionToken: cfg.S3SessionToken, PublicBaseURL: cfg.S3PublicBaseURL,
		ForcePathStyle: cfg.S3ForcePathStyle, IsPrivate: cfg.S3IsPrivate,
	}
	auth := handlers.Auth{
		Users:             repository.Users{Pool: pool},
		Entries:           repository.Entries{Pool: pool},
		PasswordReset:     repository.PasswordReset{Pool: pool},
		AccountDeletion:   repository.AccountDeletion{Pool: pool},
		EmailVerification: repository.EmailVerification{Pool: pool},
		Storage:           storageS3,
		Mailer:            mailClient,
		Config:            cfg,
		JWTSecret:         cfg.JWTSecret,
	}
	router.POST("/auth/register", authLimiter, auth.Register)
	router.POST("/auth/login", authLimiter, auth.Login)
	router.POST("/auth/refresh", authLimiter, auth.Refresh)
	router.POST("/auth/verify-email", authLimiter, auth.VerifyEmail)
	router.POST("/auth/forgot-password", forgotLimiter, auth.ForgotPassword)
	router.POST("/auth/reset-password", authLimiter, auth.ResetPassword)
	router.POST("/auth/account/delete-confirm", deleteConfirmLimiter, auth.DeleteAccountConfirm)
	router.POST("/auth/logout", mutationLimiter, auth.Logout)
	router.GET("/auth/session", middleware.Auth(cfg.JWTSecret), readLimiter, auth.Session)
	notificationSettingsRepo := repository.NotificationSettings{Pool: pool}
	notificationsRepo := repository.Notifications{Pool: pool, PushSender: pushService}
	entries := handlers.Entries{Entries: repository.Entries{Pool: pool}, Storage: storageS3, Notifications: notificationsRepo}
	storageHandler := handlers.Storage{Storage: storageS3, JWTSecret: cfg.JWTSecret, UploadAPIURL: cfg.APIPublicURL}
	notificationsHandler := handlers.Notifications{Notifications: notificationsRepo, Settings: notificationSettingsRepo, Storage: storageS3}
	pushNotificationsHandler := handlers.PushNotifications{Repo: pushSubscriptionsRepo, PushService: pushService}
	announcementsRepo := repository.Announcements{Pool: pool}
	announcementsHandler := handlers.Announcements{Announcements: announcementsRepo, Storage: storageS3}
	usersRepo := repository.Users{Pool: pool}
	inviteTokenSecret := cfg.InviteTokenSecret
	if strings.TrimSpace(inviteTokenSecret) == "" {
		inviteTokenSecret = cfg.JWTSecret
	}
	friendInvitesRepo := repository.FriendInvites{Pool: pool, TokenSecret: inviteTokenSecret}
	friends := handlers.Friends{Friends: repository.Friends{Pool: pool}, Entries: repository.Entries{Pool: pool}, Notifications: notificationsRepo, Storage: storageS3}
	friendInvites := handlers.FriendInvites{Invites: friendInvitesRepo, Notifications: notificationsRepo, Storage: storageS3}
	users := handlers.Users{Users: usersRepo, Entries: repository.Entries{Pool: pool}, Friends: repository.Friends{Pool: pool}, Storage: storageS3, AllowMockDate: allowMockDate}
	feed := handlers.Feed{Feed: repository.Feed{Pool: pool}, Notifications: notificationsRepo, Storage: storageS3}
	moderationHandler := handlers.Moderation{
		Blocks:  repository.Blocks{Pool: pool},
		Reports: repository.Reports{Pool: pool},
		Entries: repository.Entries{Pool: pool},
		Storage: storageS3,
	}
	authorized := router.Group("/", middleware.Auth(cfg.JWTSecret), middleware.CSRF())
	authorized.PATCH("/auth/password", passwordChangeLimiter, auth.ChangePassword)
	authorized.POST("/auth/resend-verification", authLimiter, auth.ResendVerification)
	authorized.POST("/auth/account/delete-request", passwordChangeLimiter, auth.DeleteAccountRequest)
	authorized.POST("/entries", mutationLimiter, entries.Save)
	authorized.DELETE("/entries/:id", mutationLimiter, entries.Delete)
	authorized.DELETE("/entries", mutationLimiter, entries.Delete)
	authorized.PATCH("/entries/:id/visibility", mutationLimiter, entries.Visibility)
	authorized.POST("/storage/entry-photos/upload-url", uploadLimiter, storageHandler.SignUpload)
	authorized.POST("/storage/entry-audio/upload-url", uploadLimiter, storageHandler.SignAudioUpload)
	authorized.PUT("/storage/entry-photos/upload/:token", uploadLimiter, storageHandler.Upload)
	authorized.POST("/storage/delete", mutationLimiter, storageHandler.DeleteObject)

	statsHandler := handlers.Stats{Entries: repository.Entries{Pool: pool}}
	authorized.GET("/entries/me", readLimiter, entries.Me)
	authorized.GET("/entries/search", readLimiter, entries.Search)
	authorized.GET("/entries/tags", readLimiter, entries.SearchTags)
	authorized.GET("/entries/friend/:friend_id", readLimiter, entries.Friend)
	authorized.GET("/entries/summary", readLimiter, entries.Summary)
	authorized.GET("/stats", readLimiter, statsHandler.Get)
	authorized.GET("/stats/tag", readLimiter, statsHandler.Tag)
	wrappedHandler := handlers.Wrapped{Entries: statsHandler.Entries, Storage: storageS3, AllowMockDate: allowMockDate}
	authorized.GET("/stats/wrapped", readLimiter, wrappedHandler.Get)
	authorized.GET("/users/search", readLimiter, friends.Search)
	authorized.GET("/users/me", readLimiter, users.Me)
	authorized.GET("/users/me/export", readLimiter, users.ExportData)
	authorized.PATCH("/users/me", mutationLimiter, users.UpdateMe)
	authorized.GET("/users/:id/profile", readLimiter, users.FriendProfile)
	authorized.POST("/friends/request", mutationLimiter, friends.Request)
	authorized.POST("/friends/accept", mutationLimiter, friends.Accept)
	authorized.POST("/friends/decline", mutationLimiter, friends.Decline)
	authorized.POST("/friends/cancel", mutationLimiter, friends.Cancel)
	authorized.DELETE("/friends/:id", mutationLimiter, friends.Unfriend)
	authorized.GET("/friends", readLimiter, friends.Accepted)
	authorized.GET("/friends/pending", readLimiter, friends.Pending)
	authorized.GET("/friends/visibility-defaults", readLimiter, friends.GetVisibilityDefaults)
	authorized.PATCH("/friends/:id/visibility-default", mutationLimiter, friends.SetVisibilityDefault)
	authorized.GET("/friends/invites", readLimiter, friendInvites.List)
	authorized.POST("/friends/invites", mutationLimiter, friendInvites.Create)
	authorized.POST("/friends/invites/:id/copy", mutationLimiter, friendInvites.Copy)
	authorized.DELETE("/friends/invites/:id", mutationLimiter, friendInvites.Revoke)
	authorized.POST("/friends/invites/inspect", readLimiter, friendInvites.Inspect)
	authorized.POST("/friends/invites/use", mutationLimiter, friendInvites.Use)

	authorized.POST("/users/:id/block", mutationLimiter, moderationHandler.Block)
	authorized.DELETE("/users/:id/block", mutationLimiter, moderationHandler.Unblock)
	authorized.GET("/users/blocked", readLimiter, moderationHandler.ListBlocked)
	authorized.POST("/reports", mutationLimiter, moderationHandler.Report)

	authorized.GET("/feed", readLimiter, feed.List)
	authorized.POST("/feed/:entry_id/like", mutationLimiter, feed.Like)
	authorized.GET("/feed/:entry_id/reactions", readLimiter, feed.GetReactions)
	authorized.GET("/feed/:entry_id/comments", readLimiter, feed.GetComments)
	authorized.POST("/feed/:entry_id/comments", mutationLimiter, feed.AddComment)
	authorized.DELETE("/feed/comments/:comment_id", mutationLimiter, feed.DeleteComment)
	authorized.PATCH("/feed/comments/:comment_id", mutationLimiter, feed.EditComment)
	authorized.GET("/notifications", readLimiter, notificationsHandler.List)
	authorized.GET("/notifications/unread-count", readLimiter, notificationsHandler.UnreadCount)
	authorized.POST("/notifications/mark-read", mutationLimiter, notificationsHandler.MarkRead)
	authorized.GET("/notifications/settings", readLimiter, notificationsHandler.GetSettings)
	authorized.PATCH("/notifications/settings", mutationLimiter, notificationsHandler.UpdateSettings)
	authorized.GET("/notifications/vapid-public-key", readLimiter, pushNotificationsHandler.VAPIDPublicKey)
	authorized.POST("/notifications/push-subscription", mutationLimiter, pushNotificationsHandler.Subscribe)
	authorized.DELETE("/notifications/push-subscription", mutationLimiter, pushNotificationsHandler.Unsubscribe)
	authorized.GET("/announcements/unread", readLimiter, announcementsHandler.GetUnread)
	authorized.GET("/announcements/active-prompt", readLimiter, announcementsHandler.GetActivePrompt)
	authorized.GET("/announcements/inbox", readLimiter, announcementsHandler.GetInbox)
	authorized.POST("/announcements/:id/dismiss", mutationLimiter, announcementsHandler.Dismiss)
	authorized.POST("/announcements/:id/acknowledge", mutationLimiter, announcementsHandler.Acknowledge)
	authorized.POST("/announcements/:id/read", mutationLimiter, announcementsHandler.MarkRead)

	admin := router.Group("/admin", middleware.Auth(cfg.JWTSecret), middleware.CSRF(), middleware.Admin(usersRepo))
	admin.GET("/entry-save-counts", readLimiter, entries.SaveCountsAdmin)
	admin.GET("/announcements", readLimiter, announcementsHandler.ListAdmin)
	admin.GET("/announcements/:id/stats", readLimiter, announcementsHandler.GetStatsAdmin)
	admin.POST("/announcements", mutationLimiter, announcementsHandler.CreateAdmin)
	admin.PATCH("/announcements/:id", mutationLimiter, announcementsHandler.UpdateAdmin)
	admin.POST("/announcements/:id/publish", mutationLimiter, announcementsHandler.PublishAdmin)
	admin.POST("/announcements/:id/unpublish", mutationLimiter, announcementsHandler.UnpublishAdmin)
	admin.POST("/announcements/:id/archive", mutationLimiter, announcementsHandler.ArchiveAdmin)
	admin.DELETE("/announcements/:id", mutationLimiter, announcementsHandler.DeleteAdmin)
	admin.GET("/reports", readLimiter, moderationHandler.ListReportsAdmin)
	admin.PATCH("/reports/:id", mutationLimiter, moderationHandler.UpdateReportStatusAdmin)
	admin.POST("/reports/:id/delete-content", mutationLimiter, moderationHandler.DeleteReportedContentAdmin)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       60 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	shutdownComplete := make(chan struct{})
	remindersCtx, stopReminders := context.WithCancel(context.Background())
	defer stopReminders()
	if pushService != nil && pool != nil {
		go pushService.RunMoodReminders(remindersCtx, notificationSettingsRepo)
	}
	go func() {
		quit := make(chan os.Signal, 1)
		signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
		sig := <-quit
		log.Printf("Received signal %v, initiating graceful shutdown...", sig)

		backupCancel()
		stopReminders()

		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		if err := srv.Shutdown(shutdownCtx); err != nil {
			log.Printf("HTTP server Shutdown error: %v", err)
		} else {
			log.Println("HTTP server stopped gracefully")
		}

		close(shutdownComplete)
	}()

	if cfg.TLSCert != "" && cfg.TLSKey != "" {
		log.Printf("MoodShare API listening on HTTPS :%s (env=%s)", cfg.Port, cfg.AppEnv)
		if err := srv.ListenAndServeTLS(cfg.TLSCert, cfg.TLSKey); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	} else {
		log.Printf("MoodShare API listening on HTTP :%s (env=%s)", cfg.Port, cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}

	<-shutdownComplete

	if pool != nil {
		pool.Close()
		log.Println("Database connection pool closed")
	}
	log.Println("Server exited cleanly")
}
