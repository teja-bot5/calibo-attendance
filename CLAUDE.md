# Notes for Claude Code (and for Teja)

Calibo AI Academy attendance + leave app. Read `README.md` for setup and the business-rule decisions.
The BRD is the source of truth for features. `ROADMAP.md` is the build order.

## Architecture
- `backend/app/models/` — SQLAlchemy 2.0 tables. Enums are VARCHAR (`db_enum`) so SQLite (dev) and Postgres (prod) share one schema.
- `backend/app/services/` — ALL business logic. Pure where possible (`attendance_calc.py` has no DB). Raise `services/errors.py` exceptions (NotFound/Forbidden/Conflict/Invalid); `main.py` turns them into HTTP responses.
- `backend/app/routers/` — thin. Pattern (copy `routers/attendance.py`):
  `require_roles(...)` dependency → `ensure_batch_access` / `ensure_learner_access` scope check → one service call.
- `backend/app/core/deps.py` — auth + RBAC. Trainers: only assigned batches. Learners: only themselves. Return 404 (not 403) for out-of-scope ids.
- `frontend/src/components/ui.jsx` — the only UI kit. Build every screen from it. `pages/staff/MarkAttendance.jsx` is the reference screen.
- `frontend/src/lib/api.js` — every request goes through `api()`. Dates are `YYYY-MM-DD` strings; use `lib/dates.js`, never `toISOString()` (UTC shift in India).

## Rules that must never break (tests cover them — keep them green)
- One attendance row per learner/batch/date (DB unique constraint).
- Mark only active learners whose `learner_batches` row covers that date; only working days; never future.
- ON_LEAVE only from approved leave. Approved-leave days are locked; admin revokes the leave to change them.
- Trainer edit window from settings; admin corrections need a reason; every change to an existing mark → `attendance_audit_logs`.
- Percentages come ONLY from `attendance_calc.summarize/combine` (via `attendance_service.learner_summary`). Never re-implement the formula in a router or the frontend.
- Never move old attendance/leave rows on a transfer — history stays with the old batch.
- Read policy values via `settings_service.get_rules(db)`, never hard-code them.

## Design (DESIGN.md "Kaggle Standard" style)
White surfaces, graphite `#1f1f1f` ink, ONE yellow accent `#ffc412` used sparingly, light `#e5e7eb` borders, no heavy shadows.
Pill buttons (24px radius), 20px inputs, 8px cards. Headlines: Jost (`h-display`, `h-lg`), body: Google Sans Flex, codes/dates: Google Sans Code (`font-mono`).
Status colours: Present green, Late amber, Absent red, On leave blue, Holiday grey (`STATUS` in ui.jsx).
Copy: short, friendly, plain words. Every screen needs loading, empty, and error states, and must work at 390px wide.

## Commands
- `cd backend && pytest -q` — run before every commit
- `cd backend && python seed.py --reset` — fresh demo data (SQLite)
- `cd backend && alembic revision --autogenerate -m "msg"` after changing models, then `alembic upgrade head`
- `cd frontend && npm run dev` / `npm run build`
