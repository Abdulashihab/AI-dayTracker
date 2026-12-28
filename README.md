# AI DayTracker

> **One sentence. Six life trackers. Total clarity.**

AI DayTracker is a real multi-user, production-ready personal life OS. Log your work duty, study sessions, walking, budget in Indian Rupees, fitness & meals, and doctor visits — manually or by typing a single natural-language sentence that AI parses into structured entries.

---

## Features

- **Passwordless Multi-User OTP Auth** — Indian mobile numbers (`+91...`) and email addresses, 6-digit hashed OTPs with a 5-minute MongoDB TTL, resend cooldown and attempt rate limits, 30-day signed JWT sessions, and strict `user_id` isolation on every query.
- **AI Magic Quick-Log** — Describe your day in one sentence (e.g. `"9h duty, 2h Python study, 5km walk, ₹180 food"`). OpenRouter extracts structured items across all 6 modules; preview/edit them and save in one click.
- **6 Core Trackers** — Work Duty, Study, Walking, Budget (Income/Expense), Fitness & Meals, Doctor Visits — full Create / Read (date, month, range filters) / Update / Delete.
- **Obsidian Bento Dashboard** — Live study & walking streaks, pending-today accountability alerts, 14-day doctor follow-up reminders, 6 KPI cards, and interactive Recharts analytics (expense donut, duty vs. study, weight & walking progress).
- **Mobile-Ready** — Responsive desktop sidebar and app-like mobile bottom tab bar with a quick-add FAB, ready for a Play Store WebView wrapper.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Single Unified Docker Container on Render                  │
│                                                             │
│  FastAPI (uvicorn main:app, Python 3.11)                    │
│    ├── /api/auth/*        OTP request/verify, /me           │
│    ├── /api/<module>      CRUD for all 6 tracker collections│
│    ├── /api/dashboard/overview   Aggregated analytics       │
│    ├── /api/ai/*          OpenRouter parse + save-parsed    │
│    ├── /api/health        Render health check               │
│    └── /*                 React SPA (backend/static/)      │
│                                                             │
│  React 18 + Vite + Tailwind CSS + Lucide + Recharts          │
└──────────────────────────┬──────────────────────────────────┘
                           │ Motor (async)
                           ▼
                  MongoDB Atlas (`ai_daytracker`)
                  users, otp_codes (TTL), 6 *_logs collections
```

**Multi-stage Dockerfile**
1. **Stage 1 (`node:20-alpine`)** — `npm ci` + `npm run build` inside `frontend/` → `frontend/dist`.
2. **Stage 2 (`python:3.11-slim`)** — `pip install -r backend/requirements.txt`, copy `backend/`, copy `frontend/dist` → `backend/static`, run `uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}` from `/app/backend`.

`backend/main.py` mounts `/assets` from `backend/static/assets`, serves real files from `backend/static`, and falls back to `backend/static/index.html` for all non-API SPA routes (`/analytics`, `/tracker/work_logs`, `/profile`), while `/api/*` always stays active (unknown API paths return a JSON 404).

---

## Project Structure

```
.
├── Dockerfile              # Multi-stage Node 20 -> Python 3.11 unified image
├── render.yaml             # Render Blueprint (single Web Service)
├── .dockerignore
├── .gitignore
├── backend/
│   ├── config.py           # Environment settings & static dir resolution
│   ├── db.py               # Motor client + startup indexes + OTP TTL index
│   ├── otp_service.py      # OTP generation, rate limits, delivery providers
│   ├── auth.py             # JWT, user upsert, /api/auth endpoints
│   ├── ai_parser.py        # OpenRouter strict-JSON parser + batch save
│   ├── routes_logs.py      # 6 module CRUD routes + /api/dashboard/overview
│   ├── main.py             # CORS, routers, /api/health, React SPA serving
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── components/     # Landing, OtpAuthCard, Layout, AiQuickLog,
    │   │                   # AccountabilityBanner, KpiCard, Charts, TrackerModal
    │   ├── pages/          # Dashboard, TrackerPage, AnalyticsPage, ProfilePage
    │   ├── context/        # AuthContext, DataContext
    │   └── lib/            # api.js, constants.js, format.js
    ├── package.json
    └── vite.config.js
```

---

## Local Development

### Prerequisites
- Python 3.11+
- Node.js 20+
- MongoDB (local `mongodb://localhost:27017` or a MongoDB Atlas URI)

### 1. Backend

```bash
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r backend/requirements.txt

cp backend/.env.example .env
# Edit .env: set MONGO_URI and JWT_SECRET at minimum

uvicorn backend.main:app --reload --port 8000
```

OpenAPI docs: `http://localhost:8000/docs`, health: `http://localhost:8000/api/health`.

> With no OTP provider keys configured in development, the backend prints the 6-digit OTP to the console and returns it as `dev_otp` in `/api/auth/request-otp` so you can log in immediately. This console fallback is **disabled when `APP_ENV=production`**.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite runs at `http://localhost:5173` and proxies `/api/*` to `http://127.0.0.1:8000`.

### 3. Run the unified container locally

```bash
docker build -t ai-daytracker .
docker run -p 8000:8000 \
  -e MONGO_URI="mongodb+srv://..." \
  -e JWT_SECRET="your-long-random-secret" \
  -e OPENROUTER_API_KEY="sk-or-v1-..." \
  ai-daytracker
```

Then visit `http://localhost:8000` — FastAPI serves both the API and the compiled React app.

---

## Environment Variables (Render)

Set these in **Render Dashboard → Web Service → Environment** (or use `render.yaml`, where secret values are `sync: false` and must be filled in the dashboard).

| Variable | Required | Description |
| --- | --- | --- |
| `MONGO_URI` | **Yes** | MongoDB Atlas connection string, e.g. `mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority`. Must allow Render egress (`0.0.0.0/0` in Atlas Network Access). |
| `JWT_SECRET` | **Yes** | Long random signing secret for 30-day JWTs. Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Never reuse the dev default in production. |
| `OPENROUTER_API_KEY` | Recommended | OpenRouter API key (`sk-or-v1-...`) powering AI Magic Quick-Log. Without it, `/api/ai/parse-log` returns a clean `503`. |
| `OPENROUTER_MODEL` | No | Model slug sent to OpenRouter. Default: `openai/gpt-4o-mini`. |
| `TELEGRAM_BOT_TOKEN` | Optional | Bot token from `@BotFather` for instant free OTP delivery to whitelisted personal numbers listed in `ADMIN_TELEGRAM_MAP`. |
| `ADMIN_TELEGRAM_MAP` | Optional | JSON mapping normalized login identifiers → Telegram chat IDs, e.g. `{"+919876543210": "123456789", "+919123456789": "987654321"}`. Phone keys are normalized automatically (`9876543210`, `+91 98765 43210` → `+919876543210`). |
| `SMTP_HOST` | Optional | SMTP server for email OTPs, e.g. `smtp.gmail.com`. |
| `SMTP_PORT` | No | SMTP port. Default: `587` (STARTTLS). Use `465` with `SMTP_USE_TLS=false` for implicit SSL setups. |
| `SMTP_USER` | Optional | SMTP account username (usually the sender email). |
| `SMTP_PASS` | Optional | SMTP password or app-specific password. `SMTP_PASSWORD` is also accepted as an alias. |
| `FAST2SMS_API_KEY` | Optional | Fast2SMS API key for Indian mobile OTP delivery when the number is not in `ADMIN_TELEGRAM_MAP`. |

### Supporting variables (defaults are set in `render.yaml`)

| Variable | Default | Description |
| --- | --- | --- |
| `APP_ENV` | `production` on Render | Enables production guards (disables dev console OTP fallback). |
| `DB_NAME` | `ai_daytracker` | MongoDB database name. |
| `FRONTEND_DIST_DIR` | `/app/backend/static` | Location of the compiled React bundle served by FastAPI. |
| `CORS_ORIGINS` | `*` | Comma-separated allowed origins. Bearer-token auth is used (no cookies). |
| `OPENROUTER_SITE_URL` | `https://ai-daytracker.onrender.com` | `HTTP-Referer` header sent to OpenRouter. |
| `OPENROUTER_APP_NAME` | `AI DayTracker` | `X-Title` header sent to OpenRouter. |
| `SMTP_FROM` | `$SMTP_USER` | From-address for email OTPs. |
| `SMTP_USE_TLS` | `true` | Enables STARTTLS for SMTP. |
| `OTP_EXPIRY_SECONDS` | `300` | OTP lifetime and MongoDB TTL (5 minutes). |
| `OTP_RESEND_COOLDOWN_SECONDS` | `60` | Minimum seconds between OTP resends. |
| `OTP_MAX_REQUESTS_PER_WINDOW` | `5` | Max OTP requests per `OTP_RATE_WINDOW_SECONDS` (900s). |
| `OTP_MAX_VERIFY_ATTEMPTS` | `5` | Max incorrect verification attempts per OTP. |
| `JWT_EXPIRE_DAYS` | `30` | JWT session lifetime in days. |
| `PORT` | Set by Render | Uvicorn listens on `${PORT:-8000}`. |

### OTP delivery priority

1. **Telegram Bot** — if the normalized identifier is in `ADMIN_TELEGRAM_MAP` and `TELEGRAM_BOT_TOKEN` is set.
2. **SMTP Email** — for email identifiers when `SMTP_HOST` and `SMTP_FROM` are set.
3. **Fast2SMS** — for Indian phone identifiers when `FAST2SMS_API_KEY` is set.
4. **Production** — if none of the above are configured, `/api/auth/request-otp` returns `503` with a clear message (no OTP is ever logged in production).

---

## Deploying to Render

1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint** and select the repo containing `render.yaml` (or create a **Web Service → Docker** manually with root `Dockerfile` and Docker build context `.`).
3. Fill in the secret environment variables listed above, especially `MONGO_URI` and `JWT_SECRET`.
4. Render builds the multi-stage image, runs `uvicorn main:app`, and monitors `GET /api/health` (returns `200 {"status":"ok","db":"connected"}` when Atlas is reachable, `503` otherwise).
5. Open the service URL — the React SPA and all `/api/*` endpoints are served from the same origin.

---

## API Reference

| Method & Path | Purpose |
| --- | --- |
| `POST /api/auth/request-otp` | `{identifier, name?}` → send 6-digit OTP |
| `POST /api/auth/verify-otp` | `{identifier, otp, name?}` → 30-day JWT + user profile |
| `GET /api/auth/me` | Authenticated user profile |
| `GET/POST /api/{module}` | List (`date`, `from_date`, `to_date`, `month`, `limit`, `skip`) / create |
| `GET/PUT/PATCH/DELETE /api/{module}/{id}` | Read / update / delete a single entry |
| `GET /api/dashboard/overview` | Today's totals, monthly budget, streaks, pending logs, follow-ups, 7-day trends |
| `POST /api/ai/parse-log` | `{text, date?}` → structured preview items |
| `POST /api/ai/save-parsed` | `{items}` → save previewed items in one call |
| `GET /api/health` | Database + service health check |

`{module}` is one of: `work_logs`, `study_logs`, `walk_logs`, `budget_logs`, `fitness_logs`, `doctor_visits` (uses `visit_date`). All protected endpoints require `Authorization: Bearer <JWT>`.
