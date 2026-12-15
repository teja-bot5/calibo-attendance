# Calibo Attendance — rules for Claude Code

Attendance + leave app for Calibo AI Academy (Admin / Trainer / Learner). Due 16 Dec 2026.
Read PRODUCT.md (what and why), DESIGN.md (how it looks), docs/PROMPTS.md (build order).
The AI Studio build in `reference/ai-studio/` is a REFERENCE for features and copy only. Never copy its styling.

## Stack (BRD "Technology Requirements")
- Frontend: React 19 + **JavaScript** (no TypeScript) + Vite + **Material UI (MUI v7)** themed from DESIGN.md, React Router, Motion (`motion/react`) for the few animations DESIGN.md allows.
- Backend: **Python FastAPI** + SQLAlchemy 2 + Alembic. **PostgreSQL** (Neon) in prod, SQLite only for local tests.
- Auth: **JWT** (access token) + **RBAC** via `require_roles(...)`. Passwords hashed (bcrypt/argon2).
- Tools: VS Code, Git/GitHub, Postman collection in `docs/postman/`.

## Architecture
- `backend/app/models/` tables · `services/` ALL business logic · `routers/` thin (`require_roles` → scope check → one service call).
- `core/deps.py` RBAC: trainers see only assigned batches, learners only themselves; out-of-scope id → 404.
- `frontend/src/theme.js` is the ONLY place colours, type, radii, spacing live. Components read the theme, never hex values.
- `frontend/src/lib/api.js` for every request. Dates are `YYYY-MM-DD` strings in IST; never `toISOString()`.

## Rules that must never break (tests cover them — keep them green)
- One attendance row per learner/batch/date. Mark only working days of that batch (per-batch weekdays with effective dates + extra class days), never future, only active learners in the batch on that date.
- % = (Present + Late) ÷ (Present + Late + Absent). Approved leave, holidays, non-working days and unmarked days are excluded. Only `attendance_calc` computes it.
- Half-day leave does not change the day's attendance status.
- ON_LEAVE only from approved leave; those days are locked; admin revokes the leave to change them.
- Trainer edit window, backdated-leave window, late grace come from settings. Admin corrections need a reason; every change → audit log.
- Leave approvers (trainer | admin | both) are an admin setting: `leave_approvers` in GET /api/settings, saved with PATCH /api/settings from Rules & settings. The `LEAVE_APPROVERS` env var is only the default until an admin saves a value.
- Multiple trainers per batch; any assigned trainer can mark.
- NEVER show a 75% line, an eligibility target, or anything that tells a learner how many classes they can miss.

## How to work (non-negotiable)
1. One screen or one feature per task. State the files you will touch first.
2. Never "make it look better". Work from DESIGN.md rules and a concrete fix list.
3. After any UI change: run the app, screenshot at **390×844 and 1440×900** (`impeccable shot` or Playwright), look, fix, then report. Code review is not a render check.
4. Run `/impeccable critique <screen>` then the unslop "signs" pass on every finished screen. Fix what they find.
5. Motion only where DESIGN.md lists it. Run `/review-animations` (Emil) after adding any.
6. `cd backend && pytest -q` and `cd frontend && npm run build` must pass before every commit. Small commits.
7. Do not add features, dependencies, dark mode or pages not in PRODUCT.md without asking.

## Skill roles (use the right one, not all at once)
| Need | Skill |
|---|---|
| Design driver, critique, audit, polish | `impeccable` (Operate mode for app screens) |
| Slop audit after a screen | `unslop` (heydamir) signs pass |
| 2–3 versions to choose from | Emil `/prototype` |
| Animation yes/no, curve, duration, review | Emil `/animate`, `/review-animations` |
| Components | MUI first; `21st` for reference only |
| Final quality / a11y | Vercel `web-design-guidelines`, `impeccable audit`, Hallmark audit gates |

## Commands
- `cd backend && pytest -q` · `uvicorn app.main:app --reload` · `python seed.py --reset`
- `cd backend && alembic revision --autogenerate -m "msg" && alembic upgrade head`
- `cd frontend && npm run dev` · `npm run build`
