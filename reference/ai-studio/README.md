# Calibo Attendance

Attendance, leave, and batch management system for **Calibo AI Academy**.

## Quick Start

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`. On first boot it initializes a SQLite database (`data/calibo.db`) and seeds demo academy data.

## Automated Tests

```bash
npm test
```

## Demo Logins

All seeded accounts use the password **`Calibo@2026`**.

| Role | Name | Email |
| :--- | :--- | :--- |
| Admin (Coordinator) | Ananya Rao | `ananya@calibo.edu` |
| Trainer | Ravi Kumar | `ravi@calibo.edu` |
| Trainer | Meera Nair | `meera@calibo.edu` |
| Learner (High attendance) | Priya Sharma | `priya@calibo.edu` |
| Learner (Mid + correction) | Rohan Verma | `rohan@calibo.edu` |
| Learner (On leave today) | Kavya Reddy | `kavya@calibo.edu` |
| Learner (Transfer history) | Vikram Singh | `vikram@calibo.edu` |
| Learner (Unassigned) | Arjun Patel | `arjun@calibo.edu` |

## Environment Variables

See `.env.example` for optional configuration:
- `PORT` (default `3000`)
- `DB_PATH` (default `./data/calibo.db`)
- `JWT_SECRET` (auto-generated ephemerally if omitted)
- `LEAVE_APPROVERS` (`both` | `trainer` | `admin`, default `both`)
- `CRON_SECRET` (optional bearer token for `POST /api/cron/unmarked-check`)
