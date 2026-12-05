"""Reports (BRD 3.8, 4.6): daily, monthly, individual learner, batch-wise.

Each report returns a JSON-ready dict; `*_sheets` turns the same dict into CSV/Excel sheets, so
a download always matches the screen. Every percentage comes from attendance_calc (through
attendance_service.batch_period) — nothing here computes one.
"""
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AttendanceStatus, Batch, Learner, LearnerBatch, LeaveApplication
from app.services import attendance_calc
from app.services.attendance_service import batch_period, get_roster
from app.services.calendar import academy_today, month_bounds, working_dates
from app.services.settings_service import Rules

LABEL = {
    AttendanceStatus.PRESENT: "Present",
    AttendanceStatus.LATE: "Late",
    AttendanceStatus.ABSENT: "Absent",
    AttendanceStatus.ON_LEAVE: "On leave",
    None: "Not marked yet",
}
SUMMARY_COLUMNS = ["Class days", "Present", "Late", "Absent", "On leave", "Leave pending", "Not marked yet",
                   "Counted days", "Attended", "Attendance %"]


def _batch_head(b: Batch) -> dict:
    return {"id": b.id, "code": b.code, "name": b.name, "course_name": b.course_name,
            "start_date": b.start_date, "end_date": b.end_date, "status": b.status}


def _summary_cells(s: dict) -> list:
    return [s["working_days"], s["present"], s["late"], s["absent"], s["on_leave"], s["pending_leave"],
            s["unmarked"], s["countable_days"], s["attended"], s["percentage"]]


def day_label(status: AttendanceStatus | None, pending: bool) -> str:
    if status is None and pending:
        return "Leave pending"
    return LABEL[status]


# ---------- daily ----------

def daily(db: Session, batch: Batch, d: date, rules: Rules) -> dict:
    roster = get_roster(db, batch.id, d, rules)
    counts = {"present": 0, "late": 0, "absent": 0, "on_leave": 0, "not_marked": 0}
    rows = []
    for r in roster["rows"]:
        counts[r.status.value.lower() if r.status else "not_marked"] += 1
        rows.append({"learner_id": r.learner_id, "learner_code": r.learner_code, "full_name": r.full_name,
                     "status": r.status, "status_label": day_label(r.status, r.pending_leave_id is not None),
                     "half_day_leave": r.half_day_leave, "marked_at": r.marked_at})
    return {"report": "daily", "batch": _batch_head(batch), "date": d,
            "is_class_day": roster["is_working_day"], "counts": counts, "rows": rows}


def daily_sheets(rep: dict) -> list:
    rows = [[r["learner_code"], r["full_name"], r["status_label"], "Yes" if r["half_day_leave"] else ""]
            for r in rep["rows"]]
    return [(f"{rep['batch']['code']} {rep['date']}", ["Code", "Learner", "Status", "Half-day leave"], rows)]


# ---------- monthly ----------

def monthly(db: Session, batch: Batch, month: str | None) -> dict:
    first, last = month_bounds(month)
    periods = batch_period(db, batch, first, last)
    days = sorted(working_dates(db, batch, first, min(last, academy_today())))
    learners = []
    for p in periods:
        cells = {}
        for d in days:
            if d in p.class_days:
                cells[d.isoformat()] = day_label(p.statuses.get(d), d in p.pending_days)
            else:
                cells[d.isoformat()] = "Not in batch"
        learners.append({"learner_id": p.learner.id, "learner_code": p.learner.learner_code,
                         "full_name": p.learner.user.full_name, "is_active": p.learner.user.is_active,
                         "summary": p.summary.as_dict(), "days": cells})
    marked_days = {d for p in periods for d in p.statuses}
    return {
        "report": "monthly", "batch": _batch_head(batch), "month": first.strftime("%Y-%m"),
        "class_days": days, "days_not_marked": [d for d in days if d not in marked_days],
        "totals": attendance_calc.combine(p.summary for p in periods).as_dict(),
        "learners": learners,
    }


def monthly_sheets(rep: dict) -> list:
    summary = [[x["learner_code"], x["full_name"], *_summary_cells(x["summary"])] for x in rep["learners"]]
    summary.append(["", "Batch total", *_summary_cells(rep["totals"])])
    day_keys = [d.isoformat() for d in rep["class_days"]]
    grid = [[x["learner_code"], x["full_name"], *[x["days"][k] for k in day_keys]] for x in rep["learners"]]
    tag = f"{rep['batch']['code']} {rep['month']}"
    return [
        (f"Summary {tag}", ["Code", "Learner", *SUMMARY_COLUMNS], summary),
        (f"Days {tag}", ["Code", "Learner", *day_keys], grid),
    ]


# ---------- individual ----------

def individual(db: Session, learner: Learner, month: str | None) -> dict:
    """Whole time in each batch, or just one month when `month` is given."""
    links = db.scalars(select(LearnerBatch).where(LearnerBatch.learner_id == learner.id)
                       .order_by(LearnerBatch.start_date)).all()
    first, last = month_bounds(month) if month else (date.min, date.max)
    per_batch, history, summaries = [], [], []
    for batch_id in dict.fromkeys(link.batch_id for link in links):
        batch = db.get(Batch, batch_id)
        periods = batch_period(db, batch, first, last, {learner.id})
        if not periods:
            continue
        p = periods[0]
        summaries.append(p.summary)
        per_batch.append({"batch": _batch_head(batch), "summary": p.summary.as_dict()})
        for d in p.class_days:
            history.append({"date": d, "batch_id": batch.id, "batch_name": batch.name,
                            "status": p.statuses.get(d),
                            "status_label": day_label(p.statuses.get(d), d in p.pending_days),
                            "half_day_leave": d in p.half_day_dates})
    leave_stmt = select(LeaveApplication).where(LeaveApplication.learner_id == learner.id)
    if month:
        leave_stmt = leave_stmt.where(LeaveApplication.from_date <= last, LeaveApplication.to_date >= first)
    leaves = [{"id": lv.id, "leave_type": lv.leave_type, "from_date": lv.from_date, "to_date": lv.to_date,
               "status": lv.status, "reason": lv.reason, "decision_remarks": lv.decision_remarks}
              for lv in db.scalars(leave_stmt.order_by(LeaveApplication.from_date.desc()))]
    u = learner.user
    return {
        "report": "individual", "month": month,
        "learner": {"learner_id": learner.id, "learner_code": learner.learner_code, "full_name": u.full_name,
                    "email": u.email, "mobile": u.mobile, "is_active": u.is_active,
                    "joining_date": learner.joining_date},
        "overall": attendance_calc.combine(summaries).as_dict(),
        "batches": per_batch,
        "history": sorted(history, key=lambda h: h["date"], reverse=True),
        "leaves": leaves,
    }


def individual_sheets(rep: dict) -> list:
    who = rep["learner"]
    hist = [[h["date"], h["batch_name"], h["status_label"], "Yes" if h["half_day_leave"] else ""]
            for h in rep["history"]]
    by_batch = [[b["batch"]["name"], *_summary_cells(b["summary"])] for b in rep["batches"]]
    by_batch.append(["All batches", *_summary_cells(rep["overall"])])
    leaves = [[lv["from_date"], lv["to_date"], lv["leave_type"], lv["status"], lv["reason"], lv["decision_remarks"]]
              for lv in rep["leaves"]]
    return [
        (f"Days {who['learner_code']}", ["Date", "Batch", "Status", "Half-day leave"], hist),
        ("Summary", ["Batch", *SUMMARY_COLUMNS], by_batch),
        ("Leaves", ["From", "To", "Type", "Status", "Reason", "Remarks"], leaves),
    ]


# ---------- batch-wise ----------

def batch_wise(db: Session, batches: list[Batch], month: str | None) -> dict:
    first, last = month_bounds(month)
    rows, all_summaries = [], []
    for b in batches:
        periods = batch_period(db, b, first, last)
        summaries = [p.summary for p in periods]
        all_summaries += summaries
        rows.append({"batch": _batch_head(b), "learners": len(periods),
                     "summary": attendance_calc.combine(summaries).as_dict()})
    return {"report": "batch-wise", "month": first.strftime("%Y-%m"), "rows": rows,
            "totals": attendance_calc.combine(all_summaries).as_dict()}


def batch_wise_sheets(rep: dict) -> list:
    rows = [[r["batch"]["code"], r["batch"]["name"], r["learners"], *_summary_cells(r["summary"])] for r in rep["rows"]]
    rows.append(["", "All batches", sum(r["learners"] for r in rep["rows"]), *_summary_cells(rep["totals"])])
    return [(f"Batches {rep['month']}", ["Code", "Batch", "Learners", *SUMMARY_COLUMNS], rows)]
