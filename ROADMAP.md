# Build plan → demo on Wed 16 Dec

Done so far: schema, auth, RBAC, attendance + leave rules with tests, 6 screens, deploy configs.
Rule: deploy at the end of every day, so there's always a working link to show.

| Day | Build | Done when |
|---|---|---|
| **Fri 4** | Run locally, read `CLAUDE.md` + the reference module. Push to GitHub. Deploy (Neon → Render → Vercel). | Live link works with demo logins |
| **Sat 5** | Admin backend: batches, trainers, learners CRUD, activate/deactivate (`todo_admin.py`). Tests. | `pytest` green, Swagger shows endpoints |
| **Sun 6** | Assign learner / transfer with history, assign trainers, holidays API. Tests for transfer + one-active-batch. | Transfer keeps old attendance on old batch |
| **Mon 7** | Admin screens: Batches (list, create, detail), People (trainers + learners, add/edit). | Admin can set up a new batch end-to-end in the UI |
| **Tue 8** | Settings screen (rules + holidays). Learner calendar API + **My attendance** month calendar. | Calendar colours match BRD 5.5 |
| **Wed 9** | Dashboards API (admin, trainer, learner — `todo_reports.py`). | Numbers match `learner_summary` |
| **Thu 10** | Dashboard screens: Admin home, Trainer batch % strip, Learner home → real dashboard endpoint. | |
| **Fri 11** | Reports: daily, monthly, individual, batch-wise (JSON first). | Monthly report shows the BRD columns |
| **Sat 12** | Report screens + CSV/Excel export. Trainer "My batches" + reports. | Export opens in Excel |
| **Sun 13** | Documents: use case diagram, DFD, ER diagram, schema, API docs (Swagger), wireframes (= screenshots). | All 17 deliverables listed in BRD §14 ticked |
| **Mon 14** | Polish: audit-log view for admin, forgot-password request flow, mobile pass, empty/error states, accessibility. | Every screen OK at 390px |
| **Tue 15** | Freeze. Fresh seed on prod, rehearse the demo script, fix only bugs. Ask 2–3 Calibo people to try it. | No new features after noon |
| **Wed 16** | Demo | |

## Demo script (5 min)
1. Admin creates a batch, adds a learner, assigns a trainer.
2. Trainer marks today ("mark the rest present", tap 2 exceptions, submit).
3. Learner applies for leave; the trainer gets a notification.
4. Trainer approves. The learner's day turns blue and the percentage is recalculated (show the 90% example).
5. Trainer tries to overwrite approved leave, and the app refuses (business rule).
6. Admin runs the monthly report, then exports to Excel.

## Ask the mentor
- Half-day leave: how should it count in the percentage? (Current choice: it doesn't change the day.)
- Working days: Mon–Sat or Mon–Fri? (Admin setting, default Mon–Sat.)
- Can trainers give final leave approval? (Admin setting, default yes.)
