# Product

## What it is
Calibo AI Academy's attendance register and leave desk. Trainers take roll call on their phone every class day; learners check whether they were marked and apply for leave; admins see which batches are unmarked, decide leaves and export reports.

## Users and their one job
| User | Device | Opens it | Main job (one tap away) |
|---|---|---|---|
| Trainer | Phone, in class | 1–2× per class day | Take roll call for today's batch and submit |
| Learner | Phone | A few times a week | See today's mark and their attendance; apply for leave |
| Admin (coordinator) | Laptop | Daily | Clear "needs you today": unmarked batches, waiting leaves, edit requests |

## Screens
- Shared: Login, Forgot/Reset password (email link + admin reset), Change password.
- Trainer: Today, Roll call (mark + submit), Attendance history, Leaves (approve/reject if allowed), My batches, Reports (own batches).
- Learner: Home, Calendar, Leaves (history + apply), Profile.
- Admin: Today, Attendance (by day / by learner / by month / audit log), Leaves, Batches, Learners (CSV import), Trainers, Reports (monthly, daily, individual, batch-wise; Excel + CSV), Holidays & class days, Rules, Requests.
- Install as an app on phones (PWA). No offline mode.

## Rules
See CLAUDE.md "Rules that must never break". Unmarked-batch check runs at 11:00 IST (cron ping).

## Tone
Plain, short, specific, sentence case, no exclamation marks. Words of the trade: "roll call", "class day", "on leave", "not marked yet", "submitted". Errors say what happened and what to do.

## Mode
Operate. The tool should disappear into the task: familiar patterns, precise details, motion only for state.
