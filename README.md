# Calibo Attendance

[![CI](https://github.com/teja-bot5/calibo-attendance/actions/workflows/ci.yml/badge.svg)](https://github.com/teja-bot5/calibo-attendance/actions/workflows/ci.yml)

Attendance and leave tracking for Calibo AI Academy. It replaces the attendance spreadsheets and "Sir, can I take leave?" chats with one app for three roles.

**Try it:** https://calibo-attendance.vercel.app (the free server sleeps, so the first load can take a minute)

![Learner home and roll call](docs/screenshots/learner-home-390.png)

## What it does

- **Trainer:** takes roll call in a few taps (Present / Late / Absent) and approves leave.
- **Learner:** sees their attendance, calendar and upcoming sessions, and applies for leave from the phone.
- **Admin:** sees every batch live, manages trainers, learners and holidays, corrects marks (with a reason), and exports reports.

Attendance % = (Present + Late) ÷ (Present + Late + Absent). Approved leave and holidays never count against a learner.

## Built with

React 19 + Vite + Material UI · Python FastAPI + SQLAlchemy · PostgreSQL · JWT login with role-based access.
Hosted free on Vercel, Render and Neon.

## Run it on your laptop

You need Python 3.12+ and Node 20+.

```bash
git clone https://github.com/teja-bot5/calibo-attendance.git
cd calibo-attendance

# Terminal 1: the API (uses SQLite, nothing to set up)
cd backend
python -m venv .venv
.venv\Scripts\activate            # Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python seed.py --reset            # fills in demo batches, trainers and learners
uvicorn app.main:app --reload     # API docs: http://localhost:8000/docs

# Terminal 2: the website
cd frontend
npm install
npm run dev                       # open http://localhost:5173
```

### Demo logins

Password for everyone: `Calibo@123`

| Role | Email |
|---|---|
| Admin | admin@calibo.demo |
| Trainer | ravi.trainer@calibo.demo |
| Learner | priya@calibo.demo |

### Tests

```bash
cd backend && pytest -q
```

## Project docs

- [Use case](docs/diagrams/use-case.md) · [Data flow](docs/diagrams/dfd.md) · [ER diagram](docs/diagrams/er-diagram.md)
- [Product brief](PRODUCT.md) · [Design system](DESIGN.md)
- Postman collection: `docs/postman/`

## Team 5

Dhanekula Institute of Engineering and Technology

| Name | Roll number |
|---|---|
| Kakollu Vaishnavi | 238T1A0569 |
| Kesiboyina Chandrika | 238T1A4250 |
| Konatham Venkata Subrahmanyeswara Rao | 238T1A1253 |
| Kundurthi Tejaswini | 238T1A0492 |
| Lanke Tejavardhan | 238T1A1258 |
