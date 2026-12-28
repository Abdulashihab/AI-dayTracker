# AI DayTracker (`ai-daytracker`) — Real Multi-User Production Spec

## Architecture & Deployment Target
- **Target:** Production multi-user web app deployed as a **single unified Docker container on Render** (FastAPI serves `/api/*` and serves the compiled React `frontend/dist` static bundle on `/*`).
- **Backend:** Python 3.11+, FastAPI, Motor (async MongoDB), Pydantic v2, PyJWT, HTTPX
- **Database:** MongoDB Atlas (`ai_daytracker`) with indexes on `user_id` and `date` across all collections.
- **Frontend:** React 18 + Vite + Tailwind CSS + Lucide React + Recharts

## Real User Authentication & Data Isolation
- **Users Collection (`users`):** `{ _id, phone_or_email, name, currency ("INR"), created_at, last_login }`
- **OTP System (`otp_codes` with 5-min MongoDB TTL):**
  - Supports real mobile numbers (`+91...`) and email login.
  - Pluggable OTP sender in `backend/otp_service.py`: supports Fast2SMS/Twilio SMS API, SMTP Email OTP, and Telegram Bot OTP (for admin/whitelisted numbers), with clean error handling.
- **Strict Multi-Tenant Isolation:** Every API route extracts `current_user["user_id"]` from the `Authorization: Bearer <JWT>` header and filters every MongoDB query by `user_id`.

## 6 Core Tracking Modules (Per User)
1. `work_logs`: `{ user_id, date, shift_start, shift_end, actual_hours, overtime_hours, shift_type, notes }`
2. `study_logs`: `{ user_id, date, subject, hours, topic, completed }`
3. `walk_logs`: `{ user_id, date, distance_km, duration_mins, steps }`
4. `budget_logs`: `{ user_id, date, type ("income"|"expense"), category, amount_inr, note }`
5. `fitness_logs`: `{ user_id, date, weight_kg, workout_type, workout_mins, clean_diet (bool), meals_summary }`
6. `doctor_visits`: `{ user_id, visit_date, doctor_name, hospital_clinic, reason, prescription_notes, next_followup_date }`

## UI/UX & Production Polish
- **Landing + Login Experience:** Clean public landing hero explaining AI DayTracker + instant OTP login/signup modal.
- **Dashboard:** Deep obsidian dark-mode Bento grid (`#090D16`), AI Magic Quick-Log bar (parses 1 sentence into multi-module logs using OpenRouter), Pending Today accountability alerts, Recharts analytics, and mobile bottom-bar navigation.
- **Deployment Ready:** Include a multi-stage `Dockerfile` (Node 20 builds React -> Python 3.11 runs FastAPI serving API + static frontend) and `render.yaml`.
