# Calibo AI Academy · Attendance & Leave Tracking

[![CI](https://github.com/teja-bot5/calibo-attendance/actions/workflows/ci.yml/badge.svg)](https://github.com/teja-bot5/calibo-attendance/actions/workflows/ci.yml)

A web app (installable on phones) that replaces attendance spreadsheets (Google Sheets / Excel) and informal leave requests at Calibo AI Academy. Admins run the academy, trainers take roll call, and learners see their attendance and ask for leave.

**Live:** https://calibo-attendance.vercel.app · **API docs (Swagger):** https://calibo-attendance-api.onrender.com/docs

> The free API sleeps when idle, so the first visit can take about a minute to wake it up.

Built by **Team 5**, Dhanekula Institute of Engineering and Technology:

| S.No. | Student name | Roll number |
|---|---|---|
| 1 | Kakollu Vaishnavi | 238T1A0569 |
| 2 | Kesiboyina Chandrika | 238T1A4250 |
| 3 | Konatham Venkata Subrahmanyeswara Rao | 238T1A1253 |
| 4 | Kundurthi Tejaswini | 238T1A0492 |
| 5 | Lanke Tejavardhan | 238T1A1258 |

![Learner home and roll call](docs/screenshots/learner-home-390.png)

## Tech stack (as asked in the BRD)

| BRD requirement | Used here |
|---|---|
| Frontend: React.js, HTML5, CSS3, JavaScript | React 19 + Vite, JavaScript |
| UI library: Bootstrap or Material UI | Material UI v7 with a custom theme |
| Backend: Spring Boot or Python Flask/FastAPI | Python FastAPI, SQLAlchemy 2, Alembic migrations |
| Database: MySQL or PostgreSQL | PostgreSQL (Neon). SQLite is used only for local runs and tests |
| Security: JWT + role-based access | JWT tokens, bcrypt passwords, role and scope checks on every endpoint |
| Tools: VS Code, Postman, Git/GitHub, DB GUI | VS Code, Postman collection in `docs/postman`, GitHub, pgAdmin (PostgreSQL's equivalent of MySQL Workbench) |
| Hosting | Vercel (frontend), Render (API), Neon (database), cron-job.org (11:00 check) |

## What each role can do

**Admin:** today's view (unmarked batches, waiting leave, requests) · batches with multiple trainers, per-batch class weekdays and a college · sessions (post classes, revisions, MasterClasses and office days to one batch, several, or every batch of a college) · trainers and learners (CSV import, transfer with history, deactivate) · holidays and extra class days · correct any attendance with a reason (audit-logged) · approve, reject or revoke leave · handle requests · daily, monthly, individual and batch-wise reports with Excel/CSV export · rules.

**Trainer:** today's roll calls · roll call (Present / Late / Absent; approved leave is locked as On leave) · sessions for their batches (college-wide posts are read-only) · edit inside the edit window, then ask the admin · history by month · their batches · leave decisions (if allowed) · reports for their batches.

**Learner:** next session and what's coming up (topics, MasterClasses, office days) · today's class and whether they're marked · overall % and this month's days · calendar · apply for full- or half-day leave (shows how many class days it covers) · cancel a waiting request · notifications · profile.

**Everyone:** the same status words everywhere (Present, Late, Absent, On leave) with a legend wherever marks show · every % is a whole number · sign in, forgot password by email link (single use, 30 minutes) or admin reset, change password, notifications. The app fills the window with a collapsible sidebar (phones get a tab bar); sign out lives in the avatar menu. Each person only sees their own scope.

**Automatic:** at 11:00 IST on class days, trainers and the admin are notified once about batches still not marked.

## Business rules

| Rule | Decision |
|---|---|
| Attendance % | (Present + Late) ÷ (Present + Late + Absent). One function: `backend/app/services/attendance_calc.py` |
| Approved leave, holidays, unmarked days | Not counted against the learner |
| Half-day leave | Doesn't change the day's mark |
| Pending leave | Doesn't count until it's decided |
| Approved-leave days | Locked. Only an admin revoking the leave can change them |
| Edits | Trainers edit inside the window; after that, an admin corrects with a reason. Every change is in the audit log |
| Who approves leave | Admin setting in Rules & settings (trainer, admin or both); the `LEAVE_APPROVERS` env var is only the default. If a batch has no trainer, admins can always decide |
| One mark per day | One row per learner, batch and date, enforced by the database |
| Batch transfer | From a chosen date; old days stay with the old batch |
| Minimum attendance | The app never shows a minimum line or how many classes can be skipped |

## Run it locally

Needs Python 3.12+ and Node 20.19+.

```powershell
# 1. API (SQLite, no database setup)
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head            # create the tables
python seed.py --reset          # demo data: 4 batches, 3 trainers, 36 learners, ~2 months, next week's sessions
uvicorn app.main:app --reload   # http://localhost:8000/docs

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                     # http://localhost:5173
```

### Demo logins (password `Calibo@123`)

| Role | Email |
|---|---|
| Admin | admin@calibo.demo |
| Trainer | ravi.trainer@calibo.demo (2 batches), anita.trainer@calibo.demo, kiran.trainer@calibo.demo |
| Learner | priya@calibo.demo (has approved and waiting leave) |

### Tests

```powershell
cd backend
pytest -q        # 161 tests. Every rule: % formula (BRD 90% example), half-day leave, leave lock, edit window, scope, sessions, reports, cron...
```

CI (`.github/workflows/ci.yml`) runs `alembic upgrade head` on an empty database, `pytest -q` and `npm run build` on every push to `main` and every pull request.

## Project structure

```
backend/
  app/
    core/       config, JWT, role/scope checks
    models/     database tables
    schemas/    request and response shapes
    routers/    API endpoints
    services/   business rules (attendance %, leave, calendar, reports, notifications)
  alembic/      database migrations
  tests/        pytest suite
  seed.py       demo data
  create_admin.py
frontend/
  src/
    pages/      admin/ trainer/ learner/ shared/ auth/ (admin/Sessions.jsx is shared with trainers)
    ui/         shared UI pieces (frame, tables, cards, sheets)
    lib/        API client, auth, dates, toasts
  public/       icons, manifest, service worker (installable, no offline mode)
docs/
  diagrams/     use case, data flow, ER diagram
  postman/      API collection (71 requests)
  screenshots/  every screen at 390×844, 820×1180 and 1440×900
```

## Documents

- [Use case diagram](docs/diagrams/use-case.md)
- [Data flow diagrams](docs/diagrams/dfd.md)
- [ER diagram and database rules](docs/diagrams/er-diagram.md)
- [Product brief](PRODUCT.md) · [Design system](DESIGN.md)
- API: Swagger at `/docs` on the API, plus `docs/postman/calibo.postman_collection.json`
- Screenshots: `docs/screenshots/`

## Deploy (free)

1. **Neon** (neon.tech): create a project and copy the connection string.
2. **Database:** from `backend`, with `DATABASE_URL` set to the Neon string, run `alembic upgrade head`, then `python seed.py` for demo data.
3. **Render** (render.com): New → Blueprint → this repo (reads `render.yaml`). Fill `DATABASE_URL`, `CORS_ORIGINS` and `APP_URL` (the Vercel URL), `ADMIN_EMAIL`, `ADMIN_PASSWORD`. Render generates `JWT_SECRET` and `CRON_SECRET`.
4. **Vercel** (vercel.com): import the repo, root directory `frontend`, set `VITE_API_URL` to the Render URL.
5. **Email (Brevo):** create a free brevo.com account, verify a sender, create an API key, and set `BREVO_API_KEY` and `MAIL_FROM` on Render. Without it, reset links are only written to the API log.
6. **cron-job.org:** `POST <api>/api/cron/unmarked-check` at 11:05 IST with header `X-Cron-Secret`, plus a `GET <api>/api/health` every 10 minutes so the free API stays awake.
