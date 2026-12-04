# Calibo AI Academy · Attendance & Leave

A role-based web app (Admin, Trainer, Learner) that replaces attendance registers and leave messages for Calibo AI Academy.

**Stack:** React (Vite) + Tailwind · FastAPI + SQLAlchemy · PostgreSQL (Neon) · JWT + RBAC
**Hosting (free):** Vercel (frontend) · Render (API) · Neon (database)

## Run it locally (5 minutes)

```bash
# 1. API — uses SQLite automatically, no database setup needed
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python seed.py --reset          # demo data: 4 batches, 3 trainers, 36 learners, ~2 months of attendance
uvicorn app.main:app --reload   # http://localhost:8000/docs  ← live API documentation

# 2. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env
npm run dev                     # http://localhost:5173
```

Demo logins (password for all: `Calibo@123`)

| Role | Login |
|---|---|
| Admin | admin@calibo.demo |
| Trainer | ravi.trainer@calibo.demo (2 batches) · anita.trainer@calibo.demo · kiran.trainer@calibo.demo |
| Learner | priya@calibo.demo (has approved + pending leave) |

Tests: `cd backend && pytest` (19 tests, including the BRD's 90% example and every access rule).

## What's built vs. what's next

| Area | Status |
|---|---|
| Database schema (all 13 BRD tables), migrations, demo seed | ✅ |
| Login, change password, JWT, role + scope checks | ✅ |
| Attendance rules: unique per day, eligibility, correction window, audit log, % calculation | ✅ tested |
| Leave workflow: apply, cancel, approve/reject, revoke, auto On Leave, notifications | ✅ tested |
| Screens: Login, Mark attendance, Leave requests, Learner home, My leaves, Change password, Notifications | ✅ |
| Admin management (batches, trainers, learners, transfer, holidays) | ⏳ spec in `backend/app/routers/todo_admin.py` |
| Dashboards + reports + CSV/Excel | ⏳ spec in `backend/app/routers/todo_reports.py` |
| Learner calendar, settings screen, audit-log view | ⏳ see `ROADMAP.md` |

## Business rules: decisions made

These are places where the BRD was open. Confirm them with the mentor; each one is a single place in the code.

1. **Half-day leave** doesn't change the day's status. The trainer marks the other half as usual and the leave is kept for history. (`services/attendance_calc.py`)
2. **Pending leave days** are left out of the percentage until the leave is decided. The trainer can still mark the day, and approval later turns it into On Leave. This is logged in the audit log.
3. **Unmarked days** don't count as Absent. A trainer forgetting to mark shouldn't hurt a learner's percentage.
4. **Approved-leave days** can't be overwritten by anyone. To correct one, the "authorized correction process" is an admin *revoking* the leave, which clears those days and logs the change.
5. **Learner's batch** lives only in `learner_batches` (with start and end dates), not as a column on `learners`. This gives transfers with full history and one active batch, enforced by the database.
6. **Configurable by admin** (`app_settings`): trainer leave approval on/off, trainer edit window (3 days), how far back leave can be applied for (2 days), working weekdays (Mon–Sat).

## Deploy (free)

1. **Neon** (neon.tech): create a project, then copy the connection string.
2. **Seed or create the admin.** From your laptop: `DATABASE_URL="<neon url>" alembic upgrade head`, then either `python seed.py` (demo) or `python create_admin.py you@calibo... "Your Name"` (real use).
3. **Render** (render.com): New, then Blueprint, then pick this repo (it reads `render.yaml`). Set `DATABASE_URL` and `CORS_ORIGINS` (your Vercel URL).
4. **Vercel** (vercel.com): import the repo with root directory `frontend`, and set `VITE_API_URL` to the Render URL.

Render's free tier sleeps after about 15 idle minutes, so the first request after that takes around 30–60 seconds. That's fine for a demo. For daily use by Calibo, either ping `/api/health` from a free uptime monitor during academy hours or move to the $7/month plan.
