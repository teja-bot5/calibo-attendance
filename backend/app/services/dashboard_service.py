"""Home screens per role (PRODUCT.md): admin "needs you today", trainer "which batch now",
learner "am I marked today, how is my attendance". Counts from batch_period / attendance_calc only.

Deliberately absent: any eligibility line, target percentage, or "classes you can still miss".
"""
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    AdminRequest,
    Batch,
    BatchStatus,
    LeaveApplication,
    LeaveStatus,
    RequestStatus,
    Role,
    User,
)
from app.services import attendance_calc, settings_service
from app.services.attendance_service import batch_period
from app.services.attendance_views import day_counts, last_class_days
from app.services.batch_service import batch_trainers
from app.services.calendar import academy_today, is_working_day, month_bounds
from app.services.people_service import current_link


def _batch_today(db: Session, batch: Batch) -> dict:
    today = academy_today()
    is_class = is_working_day(db, batch, today)
    counts = day_counts(batch_period(db, batch, today, today), today) if is_class else None
    return {"batch_id": batch.id, "code": batch.code, "name": batch.name, "is_class_day": is_class,
            "class_start_time": batch.class_start_time, "trainers": [t["full_name"] for t in batch_trainers(db, batch.id)],
            "counts": counts,
            "fully_marked": bool(counts) and counts["expected"] > 0 and counts["not_marked"] == 0}


def _month_summary(db: Session, batches: list[Batch]) -> dict:
    first, last = month_bounds(None)
    summaries = [p.summary for b in batches for p in batch_period(db, b, first, last)]
    return attendance_calc.combine(summaries).as_dict()


def _day_rows(db: Session, batches: list[Batch], first: date, upto: date) -> list[dict]:
    """One row per class day in [first, upto] across `batches` (class days only, nothing in the future).

    Every chart reads the same row: date, percentage (and pct, the same number), counts
    {present, late, absent, on_leave}, the same four flat, and attended / countable_days.
    Percentage is attendance_calc's: (Present + Late) / (Present + Late + Absent); None when nothing counts.
    """
    upto = min(upto, academy_today())
    if upto < first:
        return []
    periods = [p for b in batches for p in batch_period(db, b, first, upto)]
    dates = sorted({d for p in periods for d in p.class_days if first <= d <= upto})
    out = []
    for d in dates:
        s = attendance_calc.combine(
            attendance_calc.summarize([d], p.statuses, p.pending_days)
            for p in periods if d in p.class_days
        )
        counts = {"present": s.present, "late": s.late, "absent": s.absent, "on_leave": s.on_leave}
        out.append({"date": d, "percentage": s.percentage, "pct": s.percentage, "counts": counts, **counts,
                    "attended": s.attended, "countable_days": s.countable_days})
    return out


def _month_days(db: Session, batches: list[Batch]) -> list[dict]:
    """This calendar month so far (admin chart)."""
    first, last = month_bounds(None)
    return _day_rows(db, batches, first, last)


LAST_DAYS = 30


def _last_days(db: Session, batches: list[Batch], n: int = LAST_DAYS) -> list[dict]:
    """The last n days up to today (trainer 1M chart)."""
    today = academy_today()
    return _day_rows(db, batches, today - timedelta(days=n - 1), today)


def admin(db: Session) -> dict:
    active = list(db.scalars(select(Batch).where(Batch.status == BatchStatus.ACTIVE).order_by(Batch.name)))
    today_rows = [_batch_today(db, b) for b in active]
    learners = db.scalar(select(func.count(User.id)).where(User.role == Role.LEARNER, User.is_active.is_(True)))
    trainers = db.scalar(select(func.count(User.id)).where(User.role == Role.TRAINER, User.is_active.is_(True)))
    return {
        "date": academy_today(),
        "needs_you": {
            "not_marked_batches": [r for r in today_rows if r["is_class_day"] and r["counts"]["not_marked"] > 0],
            "pending_leaves": db.scalar(select(func.count(LeaveApplication.id))
                                        .where(LeaveApplication.status == LeaveStatus.PENDING)),
            "pending_requests": db.scalar(select(func.count(AdminRequest.id))
                                          .where(AdminRequest.status == RequestStatus.PENDING)),
        },
        "people": {"active_learners": learners, "active_trainers": trainers, "active_batches": len(active)},
        "today": today_rows,
        "month": _month_summary(db, active),
        "month_days": _month_days(db, active),
    }


def trainer(db: Session, user: User, batch_ids: set[int]) -> dict:
    batches = list(db.scalars(select(Batch).where(Batch.id.in_(batch_ids)).order_by(Batch.name)))
    active = [b for b in batches if b.status == BatchStatus.ACTIVE]
    first, last = month_bounds(None)
    mode = settings_service.leave_approvers(db)
    return {
        "date": academy_today(),
        "today": [_batch_today(db, b) for b in active],
        "pending_leaves": db.scalar(select(func.count(LeaveApplication.id)).where(
            LeaveApplication.status == LeaveStatus.PENDING, LeaveApplication.batch_id.in_(batch_ids))),
        "can_decide_leave": mode in ("trainer", "both"),
        # All my active batches together this month (attendance_calc.combine), for the overview hero.
        "month_all": _month_summary(db, active),
        "month": [
            {"batch_id": b.id, "name": b.name,
             "summary": attendance_calc.combine(p.summary for p in batch_period(db, b, first, last)).as_dict()}
            for b in active
        ],
        # Last 30 days, class days only, all assigned batches together (the 1M chart). Same rows as admin's.
        "month_days": _last_days(db, batches),
    }


def learner(db: Session, user: User) -> dict:
    lr = user.learner
    link = current_link(db, lr.id) if lr else None
    base = {"date": academy_today(), "learner_id": lr.id if lr else None, "full_name": user.full_name,
            "learner_code": lr.learner_code if lr else None}
    if link is None:
        return base | {"batch": None, "today": None, "summary": None, "recent": [], "pending_leaves": 0}
    batch = db.get(Batch, link.batch_id)
    today = academy_today()
    period = next(iter(batch_period(db, batch, batch.start_date, today, {lr.id})), None)
    is_class = period is not None and today in period.class_days
    return base | {
        "batch": {"id": batch.id, "code": batch.code, "name": batch.name, "course_name": batch.course_name,
                  "start_date": batch.start_date, "end_date": batch.end_date,
                  "class_start_time": batch.class_start_time,
                  "trainers": [t["full_name"] for t in batch_trainers(db, batch.id)]},
        # Who decides a leave request (setting leave_approvers), for "Goes to … and the admin".
        "leave_approvers": settings_service.leave_approvers(db),
        "today": {"is_class_day": is_class,
                  "status": period.statuses.get(today) if is_class else None,
                  "leave_pending": is_class and today in period.pending_days,
                  "half_day_leave": is_class and today in period.half_day_dates},
        "summary": period.summary.as_dict() if period else None,
        "recent": last_class_days(period) if period else [],
        "pending_leaves": db.scalar(select(func.count(LeaveApplication.id)).where(
            LeaveApplication.learner_id == lr.id, LeaveApplication.status == LeaveStatus.PENDING)),
    }
