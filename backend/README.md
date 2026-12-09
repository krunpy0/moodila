# Moodila — Backend (Go)

High-performance REST API powering **Moodila**. Built with Go 1.25 and Gin, using pure SQL queries through `pgxpool` with PostgreSQL (no ORM).

---

## Architecture & Features

- **Language & Runtime:** Go 1.25.0, Gin web framework.
- **Database:** PostgreSQL (15+) via `jackc/pgx/v5` connection pool with `QueryExecModeSimpleProtocol`.
- **Authentication & Security:**
  - Double JWT (`access_token` and `refresh_token`) stored strictly in `HttpOnly` cookies.
  - Protected mutations require `X-CSRF-Token`. See [authentication](../docs/authentication.md) for the service worker exception and logout handling.
  - Password changes and successful session invalidation on logout prevent refresh with older versioned tokens. Issued access tokens can remain valid until expiry (15 minutes).
  - Per-endpoint token-bucket rate limiting.
- **Media Processing & S3 Storage:**
  - Photo uploads are routed through the API (`PUT /storage/entry-photos/upload/:token`).
  - The server validates JPEG and PNG images, scales them down to a maximum side of 1920 pixels if needed, and re-encodes them as JPEG at quality 80. WebP and GIF are uploaded without re-encoding.
  - A semaphore allows two concurrent uploads from body read through the S3 upload.
  - Voice memos use signed tickets and the same API upload route, with no transcoding.
- **Notifications:**
  - In-app notification center for friend requests, post reactions, comments, and new posts (`new_post`).
  - Web Push notifications (VAPID RFC 8292) dispatched via an asynchronous background worker pool.
- **Automated Backups:**
  - When configured, the scheduler sends compressed SQL dumps to Google Drive. Moodila uploads the gzip file without application-level encryption. See [retention and restore behavior](../docs/deployment.md#5-резервное-копирование-и-восстановление).

---

## Project Structure

```text
backend/
├── cmd/
│   ├── api/             # Main HTTP server entrypoint
│   ├── backup/          # Manual database backup CLI runner
│   ├── token/           # Google Drive OAuth2 token generator
│   ├── verify_feed/     # Feed latency and consistency verifier
│   └── verify_keys/     # Verify normalized media object keys
├── internal/
│   ├── backup/          # Automated backup scheduler and Google Drive client
│   ├── config/          # Environment variable parser and defaults
│   ├── db/              # pgxpool setup and SQL migration engine
│   ├── handlers/        # Gin HTTP route handlers
│   ├── mailer/          # Transactional email service (Resend)
│   ├── middleware/      # Auth, CSRF, admin check, rate limiting, CORS, logger
│   ├── models/          # Domain models and request/response DTOs
│   ├── repository/      # Pure SQL repositories and in-memory caches
│   ├── services/push/   # Web Push notification dispatcher and worker pool
│   └── storage/         # S3 client and image processing
└── migrations/          # Sequential, transactional SQL migrations
```

---

## Local Development Setup

### 1. Prerequisites

- Go 1.25 or higher
- PostgreSQL 15+ (local, Docker, or managed instance)

### 2. Configure Environment

Copy the example environment configuration:

```bash
cp .env.example .env
```

Set your PostgreSQL connection string in `.env`:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/moodila
```

Set `JWT_SECRET` to a random secret of at least 32 bytes. You can generate one with `openssl rand -hex 32`. For local plain HTTP, set `COOKIE_SECURE=false`.

### 3. Run the Server

```bash
go run ./cmd/api
```

On startup, the API attempts to apply pending migrations in order. It logs connection or migration failures and continues starting.

### 4. Running Tests

- Run the Go test suite. Tests that require PostgreSQL may skip without a configured connection:
  ```bash
  go test ./...
  ```
- Run the hidden-entry integration test with a separate test PostgreSQL database specified by `DATABASE_URL`. See [AGENTS.md](../AGENTS.md#6-правила-проверки-изменений-verification) for the other database-dependent suites:
  ```bash
  go test -v ./internal/handlers -run TestHiddenEntriesE2E
  ```

---

## Key API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | HTTP 200 from the handler with database ping status in the `db` field. See [operational checks](../docs/deployment.md#7-проверки-после-деплоя). |
| `GET` | `/app/features` | Seasonal themes and dynamic feature flags |
| `POST`| `/auth/register` | Register a new user account |
| `POST`| `/auth/login` | Authenticate user and issue HttpOnly cookies |
| `POST`| `/auth/refresh` | Rotate access token using refresh cookie |
| `POST`| `/auth/logout` | Check CSRF when auth cookies are present, attempt refresh invalidation, and clear cookies |
| `GET` | `/auth/session` | Inspect current session and user info |
| `GET` | `/feed` | Friends' social feed with keyset pagination |
| `POST`| `/entries` | Create or update daily mood journal entry |
| `GET` | `/entries/me` | Fetch personal calendar entries for a month |
| `GET` | `/stats` | Aggregate mood statistics and analytics |
| `GET` | `/notifications` | User notifications list and unread count |
| `PUT` | `/storage/entry-photos/upload/:token` | Resizing and uploading entry photo |
