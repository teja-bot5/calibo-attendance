"""Read-only attendance views: per-day batch counts, trainer history, learner calendar, audit log.

All counts come from attendance_service.batch_period, the same source as the reports.
"""
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.models import Attendance, AttendanceAudit, Batch, Learner, LearnerBatch, User
from app.models.enums import AttendanceStatus
from app.services.attendance_service import LearnerPeriod, batch_period
from app.services.calendar import academy_today, month_bounds, resolve_days
from app.services.settings_service import Rules


def day_counts(periods: list[LearnerPeriod], d: date) -> dict:
    """Roll-call counts for one class day. A learner counts if they were in the batch that day and
    are active, or were marked that day (so a later deactivation doesn't rewrite history)."""
    c = {"expected": 0, "present": 0, "late": 0, "absent": 0, "on_leave": 0, "not_marked": 0}
    for p in periods:
        if d not in p.class_days:
            continue
        status = p.statuses.get(d)
        if status is None and not p.learner.user.is_active:
            continue
        c["expected"] += 1
        c[status.value.lower() if status else "not_marked"] += 1
    c["marked"] = c["expected"] - c["not_marked"]
    return c


def _last_roll_call_save(db: Session, batch_id: int, first: date, last: date) -> dict:
    """Per date: when the roll call was last saved and by whom. Leave rows (written on approval) don't count."""
    recs = db.scalars(select(Attendance).where(Attendance.batch_id == batch_id, Attendance.date >= first,
                                               Attendance.date <= last,
                                               Attendance.status != AttendanceStatus.ON_LEAVE)).all()
    best: dict = {}
    for r in recs:
        at, by = (r.updated_at, r.updated_by) if r.updated_at else (r.marked_at, r.marked_by)
        if at and (r.date not in best or at > best[r.date][0]):
            best[r.date] = (at, by)
    names = {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_({b for _, b in best.values() if b})))}
    return {d: (at, names.get(by)) for d, (at, by) in best.items()}


def batch_history(db: Session, batch: Batch, month: str | None, rules: Rules) -> dict:
    """Trainer 'Attendance history': each class day of the month with counts and whether it can still be edited."""
    first, last = month_bounds(month)
    periods = batch_period(db, batch, first, last)
    days = resolve_days(db, batch, first, min(last, academy_today()))
    today = academy_today()
    last_save = _last_roll_call_save(db, batch.id, first, last)
    rows = []
    for d, info in sorted(days.items(), reverse=True):
        if not info.is_class_day:
            continue
        left = rules.trainer_correction_window_days - (today - d).days
        saved_at, saved_by = last_save.get(d, (None, None))
        rows.append({"date": d, "is_extra_class": info.is_extra_class, **day_counts(periods, d),
                     "trainer_can_edit": left >= 0, "edit_days_left": max(left, 0),
                     "saved_at": saved_at, "saved_by_name": saved_by})
    return {"batch_id": batch.id, "batch_name": batch.name, "month": first.strftime("%Y-%m"), "days": rows}


def learner_calendar(db: Session, learner: Learner, month: str | None) -> dict:
    """Every date of the month for one learner: class day or not (and why), status, leave."""
    first, last = month_bounds(month)
    today = academy_today()
    links = db.scalars(select(LearnerBatch).where(
        LearnerBatch.learner_id == learner.id, LearnerBatch.start_date <= last,
        (LearnerBatch.end_date.is_(None)) | (LearnerBatch.end_date >= first))).all()
    out: dict[date, dict] = {}
    for batch_id in dict.fromkeys(link.batch_id for link in links):
        batch = db.get(Batch, batch_id)
        mine = [link for link in links if link.batch_id == batch_id]
        infos = resolve_days(db, batch, first, last)
        period = next(iter(batch_period(db, batch, first, last, {learner.id})), None)
        for d, info in infos.items():
            if not any(link.covers(d) for link in mine):
                continue
            status = period.statuses.get(d) if period else None
            out[d] = {
                "date": d, "batch_id": batch.id, "batch_name": batch.name, "is_class_day": info.is_class_day,
                "reason": info.reason, "holiday_name": info.holiday_name, "is_extra_class": info.is_extra_class,
                "is_future": d > today, "status": status,
                "leave_pending": bool(period and d in period.pending_days),
                "half_day_leave": bool(period and d in period.half_day_dates),
            }
    days = []
    d = first
    while d <= last:
        days.append(out.get(d) or {"date": d, "batch_id": None, "batch_name": None, "is_class_day": False,
                                   "reason": "Not in a batch", "holiday_name": None, "is_extra_class": False,
                                   "is_future": d > today, "status": None, "leave_pending": False,
                                   "half_day_leave": False})
        d += timedelta(days=1)
    return {"learner_id": learner.id, "month": first.strftime("%Y-%m"), "days": days}


def audit_log(db: Session, *, learner_id: int | None, batch_id: int | None, start: date | None,
              end: date | None, limit: int = 500) -> list[dict]:
    learner_user = aliased(User)
    changer = aliased(User)
    stmt = (
        select(AttendanceAudit, learner_user.full_name, Learner.learner_code, Batch.name, changer.full_name)
        .join(Learner, Learner.id == AttendanceAudit.learner_id)
        .join(learner_user, learner_user.id == Learner.user_id)
        .join(Batch, Batch.id == AttendanceAudit.batch_id)
        .outerjoin(changer, changer.id == AttendanceAudit.changed_by)
        .order_by(AttendanceAudit.changed_at.desc(), AttendanceAudit.id.desc())
        .limit(limit)
    )
    if learner_id:
        stmt = stmt.where(AttendanceAudit.learner_id == learner_id)
    if batch_id:
        stmt = stmt.where(AttendanceAudit.batch_id == batch_id)
    if start:
        stmt = stmt.where(AttendanceAudit.date >= start)
    if end:
        stmt = stmt.where(AttendanceAudit.date <= end)
    return [
        {"id": a.id, "date": a.date, "learner_id": a.learner_id, "learner_name": lname, "learner_code": code,
         "batch_id": a.batch_id, "batch_name": bname, "old_status": a.old_status, "new_status": a.new_status,
         "source": a.source, "reason": a.reason, "changed_by_name": cname, "changed_at": a.changed_at}
        for a, lname, code, bname, cname in db.execute(stmt)
    ]


def last_class_days(period: LearnerPeriod, n: int = 10) -> list[dict]:
    return [{"date": d, "status": period.statuses.get(d), "leave_pending": d in period.pending_days,
             "half_day_leave": d in period.half_day_dates}
            for d in sorted(period.class_days, reverse=True)[:n]]
