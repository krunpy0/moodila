# Moodila

A cozy, private mood tracker and micro-journal for you and your close circle.

<p align="center">
  <img src="docs/screenshots/desktop-home.png" alt="Moodila Desktop & App Preview" width="100%" />
</p>

---

## What is Moodila?

**Moodila** is an intimate, self-hosted web app designed to help you check in with yourself, build emotional awareness, and stay connected with the people who matter most.

Unlike typical social media, Moodila has no algorithmic feeds, no follower counts, and no pressure to perform. It is a calm, personal space where you can record your days, observe how your mood shifts over time, and selectively share moments with close friends under your own privacy rules.

---

## ✨ Features

### For Everyday Journaling

- **Fast Mood Logging:** Check in with a single tap on a 5-point scale (from _Awful_ to _Rad_).
- **Rich Entries:** Add written reflections, categorized tags (Positive, Neutral, Difficult), photos, or voice notes.
- **Visual Calendar:** Monthly overview showing dominant moods, top tags of the month, and smooth day-by-day browsing.
- **Meaningful Insights:** Clear charts, weekday heatmaps, and tag correlation trends to help you understand your emotional patterns over time.

<p align="center">
  <img src="docs/screenshots/home-journal.png" width="48%" alt="Quick Mood Logging & Recent Entries" />
  <img src="docs/screenshots/entry-editor.png" width="48%" alt="Rich Entry Editor with Categorized Tags" />
</p>

<p align="center">
  <img src="docs/screenshots/calendar-view.png" width="48%" alt="Visual Monthly Mood Calendar" />
  <img src="docs/screenshots/analytics-insights.png" width="48%" alt="Emotional Insights and Analytics" />
</p>

### For Staying Connected

- **Calm, Chronological Feed:** See what your friends have been up to in a quiet, chronological feed without algorithms or ads.
- **Friendly Interactions:** React with emojis and leave comments on friends' shared days.
- **Gentle Notifications:** In-app notification center and optional Web Push alerts when friends interact with your entries.

<p align="center">
  <img src="docs/screenshots/friends-feed.png" width="48%" alt="Calm Chronological Feed with Friends" />
</p>

### Thoughtful Privacy & Control

- **Sharing with Friends:** New entries can be seen by accepted friends unless you hide the entry or restrict visibility for individual friends.
- **Two-Tier Privacy:** Set default visibility per friend, or override visibility on specific days.
- **New Friend Protection:** Historical entries with custom privacy rules stay hidden when accepting new friend requests.
- **Self-Hosted Data:** Entries are stored in your configured PostgreSQL database and attachments in S3-compatible storage. Database backups can be sent to Google Drive.

<p align="center">
  <img src="docs/screenshots/friends-privacy.png" width="48%" alt="Friends List" />
  <img src="docs/screenshots/privacy-settings.png" width="48%" alt="Two-Tier Friend Privacy Settings" />
</p>

### Design & Experience

- **14 Expressive Themes:** 7 color palettes (Classic, Forest, Ocean, Lavender, Terracotta, Aurora, and Sakura) in both Light and Dark modes, plus seasonal dynamic themes.
- **Installable PWA:** Works on iOS, Android, and desktop with cached app assets, an offline entry queue scoped to the signed-in account, and safe-area support.
- **Bilingual:** Full English and Russian localization.

<p align="center">
  <img src="docs/screenshots/theme-picker.png" width="31%" alt="Appearance Theme Picker" />
  <img src="docs/screenshots/calendar-sakura-light.png" width="31%" alt="Sakura Light Theme with Ambient Petals" />
  <img src="docs/screenshots/home-forest-dark.png" width="31%" alt="Forest Dark Theme (Pine & Matcha)" />
</p>

---

## 🛠️ Architecture & Tech Stack

Moodila targets a small VPS (1 vCPU / 1 GB RAM). Capacity depends on workload and deployment.

| Layer            | Technologies                      | Highlights                                                                               |
| ---------------- | --------------------------------- | ---------------------------------------------------------------------------------------- |
| **Backend**      | Go 1.25, Gin, `pgxpool`           | Pure SQL (no ORM overhead), token-bucket rate limiting, secure cookie sessions with CSRF |
| **Frontend**     | React 19, Vite 8, Tailwind CSS    | TanStack React Query v5 caching, Oxlint, mobile-first responsive layout                  |
| **Database**     | PostgreSQL 15+                    | Optimized LATERAL joins and keyset pagination for fast feed queries                      |
| **Storage**      | S3-compatible (AWS S3, R2, MinIO) | Server-side image resizing (1920px JPEG) with concurrency throttling                     |
| **Integrations** | VAPID Web Push, Resend Email      | Push worker pool, transactional emails for password resets                               |
| **Backups**      | Google Drive API v3               | Automated scheduled database dumps with retention pruning                                |

---

## 🚀 Getting Started

### Prerequisites

- [Go 1.25+](https://go.dev/)
- [Node.js 22.12+](https://nodejs.org/) and `npm` (CI uses Node.js 22)
- [PostgreSQL 15+](https://www.postgresql.org/) (local installation or Docker)

---

### Step 1: Start PostgreSQL (Docker)

If you don't have a local PostgreSQL instance running, use the included Docker Compose configuration:

```bash
docker compose up -d postgres
```

This starts a local PostgreSQL instance on `localhost:5432` with user `postgres`, password `postgres`, and database `moodila`.

---

### Step 2: Set Up & Run the Backend

1. Navigate to the backend directory:

   ```bash
   cd backend
   ```

2. Copy the sample environment file:

   ```bash
   cp .env.example .env
   ```

3. Ensure `DATABASE_URL` in `backend/.env` points to your PostgreSQL instance:

   ```env
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/moodila
   ```

   Set `JWT_SECRET` to a random secret of at least 32 bytes. You can generate one with `openssl rand -hex 32`. For local plain HTTP, set `COOKIE_SECURE=false`.

4. Run the API:
   ```bash
   go run ./cmd/api
   ```
   The API attempts to apply pending migrations on startup. Check the startup logs for migration errors.

---

### Step 3: Set Up & Run the Frontend

1. Open a new terminal and navigate to the frontend directory:

   ```bash
   cd frontend
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. (Optional) Copy `.env.example` if your backend runs on a different port:

   ```bash
   cp .env.example .env
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## ⚙️ Configuration Overview

All configuration is managed via environment variables. Refer to the respective example files for complete documentation and defaults:

- **[`backend/.env.example`](backend/.env.example):** Database connection, JWT secrets, CORS origins, S3 media storage credentials, Web Push (VAPID) keys, transactional email (Resend), and automated Google Drive backups.
- **[`frontend/.env.example`](frontend/.env.example):** Backend API URL and optional client-side monitoring.

---

## 📚 Documentation & Developer Guides

- **[AGENTS.md](AGENTS.md):** Architectural guide and workflows for developers and AI agents.
- **[docs/current-state.md](docs/current-state.md):** Detailed technical status of all subsystems, versions, and testing.
- **[docs/architecture.md](docs/architecture.md):** High-level system architecture and data flows.
- **[docs/database.md](docs/database.md):** Database schema, indexing strategies, and migration rules.
- **[docs/decisions/](docs/decisions/):** Architectural Decision Records (ADRs).
- **[docs/features/](docs/features/):** Detailed breakdowns of Feed, Friends & Privacy, and Announcements.

---

## 📄 License & Usage

Hosting, deployment, and operation of this project are permitted strictly for personal and non-commercial purposes. Commercial hosting, offering this application as a paid service (SaaS), or any form of monetization is not permitted.
