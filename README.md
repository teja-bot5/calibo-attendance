<div align="center">

# Calibo Attendance

**Attendance and leave for Calibo AI Academy. One place for trainers, learners and the admin.**

[**Open the live app →**](https://calibo-attendance.vercel.app)

[![CI](https://github.com/teja-bot5/calibo-attendance/actions/workflows/ci.yml/badge.svg)](https://github.com/teja-bot5/calibo-attendance/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

<img src="docs/hero.png" alt="Calibo Attendance on a laptop and two phones" width="100%">

</div>

## Why

Attendance lived in spreadsheets. Leave requests got lost in chats. The numbers the academy needed sat on someone's laptop.
Calibo Attendance puts all of it in one app, with a view for each role.

| | Trainer | Learner | Admin |
|---|---|---|---|
| **Daily** | Roll call in a few taps (Present / Late / Absent) | Today's classes and own attendance | Every batch, live |
| **Leave** | Approve or reject requests | Apply from the phone, get notified | See and manage all requests |
| **Records** | Batch history and reports | Calendar of every class day | Corrections with a reason, audit log, CSV reports |

Attendance % = (Present + Late) ÷ (Present + Late + Absent). Approved leave and holidays never count against a learner.

## Try it

Open **[calibo-attendance.vercel.app](https://calibo-attendance.vercel.app)** and sign in with a demo account. The password for every account is `Calibo@123`.

| Role | Email |
|---|---|
| Admin | `admin@calibo.demo` |
| Trainer | `ravi.trainer@calibo.demo` |
| Learner | `priya@calibo.demo` |

> The API runs on a free server. If it has been idle, the first sign-in can take up to a minute.

## Run it locally

Needs Python 3.12+ and Node 20+.

```bash
git clone https://github.com/teja-bot5/calibo-attendance.git
cd calibo-attendance
```

**API** (uses SQLite locally, nothing to set up)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python seed.py --reset          # demo batches, trainers and learners
uvicorn app.main:app --reload   # http://localhost:8000/docs
```

**Web app** (in a second terminal)

```bash
cd frontend
npm install
npm run dev                     # http://localhost:5173
```

**Tests**

```bash
cd backend && pytest -q
```

## Built with

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Material UI |
| Backend | Python, FastAPI, SQLAlchemy, Alembic |
| Database | PostgreSQL (Neon) |
| Auth | JWT with role-based access |
| Hosting | Vercel (web), Render (API) |

## Docs

- [Use case diagram](docs/diagrams/use-case.md) · [Data flow](docs/diagrams/dfd.md) · [ER diagram](docs/diagrams/er-diagram.md)
- [Product brief](PRODUCT.md) · [Design system](DESIGN.md)
- Postman collection in `docs/postman/`

## Team 5

| Name | Roll number |
|---|---|
| Kakollu Vaishnavi | 238T1A0569 |
| Kesiboyina Chandrika | 238T1A4250 |
| Konatham Venkata Subrahmanyeswara Rao | 238T1A1253 |
| Kundurthi Tejaswini | 238T1A0492 |
| Lanke Tejavardhan | 238T1A1258 |

<div align="center"><sub>Dhanekula Institute of Engineering and Technology</sub></div>
