"""Batches, trainers on batches, class-day schedules and holidays / extra class days (BRD 3.3, 3.5).

Changing the calendar can make already-marked days stop counting (a new OFF day, or a schedule
that drops a weekday). Those changes need `confirm=True`; without it the service raises a 409
whose details say how many marks are affected. Marks are never deleted — they just stop counting.
"""
import re
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    Attendance,
    Batch,
    BatchSchedule,
    BatchStatus,
    DayKind,
    Holiday,
    Learner,
    LearnerBatch,
    Trainer,
    TrainerBatch,
    User,
)
from app.services.calendar import academy_today, format_weekdays, schedules_for, weekdays_on
from app.services.errors import Conflict, Invalid, NotFound


def get_batch(db: Session, batch_id: int) -> Batch:
    batch = db.get(Batch, batch_id)
    if batch is None:
        raise NotFound("Batch not found")
    return batch


def next_code(db: Session, column, prefix: str, width: int) -> str:
    """BAT-001, LRN-0001, ... one more than the highest existing number with that prefix."""
    best = 0
    for code in db.scalars(select(column).where(column.like(f"{prefix}-%"))):
        m = re.fullmatch(rf"{prefix}-(\d+)", code)
        if m:
            best = max(best, int(m.group(1)))
    return f"{prefix}-{best + 1:0{width}d}"


# ---------- read ----------

def batch_trainers(db: Session, batch_id: int) -> list[dict]:
    rows = db.execute(
        select(TrainerBatch, Trainer, User)
        .join(Trainer, Trainer.id == TrainerBatch.trainer_id)
        .join(User, User.id == Trainer.user_id)
        .where(TrainerBatch.batch_id == batch_id)
        .order_by(TrainerBatch.is_primary.desc(), User.full_name)
    ).all()
    return [
        {"trainer_id": t.id, "user_id": u.id, "trainer_code": t.trainer_code, "full_name": u.full_name,
         "is_primary": tb.is_primary}
        for tb, t, u in rows
    ]


def current_learner_count(db: Session, batch_id: int, on: date | None = None) -> int:
    on = on or academy_today()
    return db.scalar(
        select(func.count(LearnerBatch.id))
        .join(Learner, Learner.id == LearnerBatch.learner_id)
        .join(User, User.id == Learner.user_id)
        .where(LearnerBatch.batch_id == batch_id, LearnerBatch.start_date <= on,
               or_(LearnerBatch.end_date.is_(None), LearnerBatch.end_date >= on), User.is_active.is_(True))
    ) or 0


def schedule_out(s: BatchSchedule) -> dict:
    return {"id": s.id, "batch_id": s.batch_id, "weekdays": sorted(s.weekday_set), "effective_from": s.effective_from}


def batch_out(db: Session, batch: Batch) -> dict:
    return {
        "id": batch.id, "code": batch.code, "name": batch.name, "course_name": batch.course_name,
        "college": batch.college, "start_date": batch.start_date, "end_date": batch.end_date, "class_start_time": batch.class_start_time,
        "status": batch.status, "learner_count": current_learner_count(db, batch.id),
        "trainers": batch_trainers(db, batch.id),
        "weekdays_today": sorted(weekdays_on(schedules_for(db, batch.id), academy_today())),
    }


def batch_detail(db: Session, batch: Batch) -> dict:
    today = academy_today()
    rows = db.execute(
        select(LearnerBatch, Learner, User)
        .join(Learner, Learner.id == LearnerBatch.learner_id)
        .join(User, User.id == Learner.user_id)
        .where(LearnerBatch.batch_id == batch.id, or_(LearnerBatch.end_date.is_(None), LearnerBatch.end_date >= today))
        .order_by(User.full_name)
    ).all()
    learners = [
        {"learner_id": lr.id, "learner_code": lr.learner_code, "full_name": u.full_name, "email": u.email,
         "is_active": u.is_active, "start_date": lb.start_date}
        for lb, lr, u in rows
    ]
    return batch_out(db, batch) | {
        "learners": learners,
        "schedules": [schedule_out(s) for s in schedules_for(db, batch.id)],
    }


def list_batches(db: Session, *, status: BatchStatus | None, q: str | None, only_ids: set[int] | None,
                 college: str | None = None) -> list[Batch]:
    stmt = select(Batch).order_by(Batch.start_date.desc(), Batch.name)
    if college:
        stmt = stmt.where(func.lower(Batch.college) == college.strip().lower())
    if status:
        stmt = stmt.where(Batch.status == status)
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(Batch.name).like(like), func.lower(Batch.code).like(like),
                              func.lower(Batch.course_name).like(like)))
    if only_ids is not None:
        stmt = stmt.where(Batch.id.in_(only_ids))
    return list(db.scalars(stmt))


# ---------- write ----------

def _name_taken(db: Session, name: str, exclude_id: int | None = None) -> bool:
    stmt = select(Batch.id).where(func.lower(Batch.name) == name.strip().lower())
    if exclude_id:
        stmt = stmt.where(Batch.id != exclude_id)
    return db.scalar(stmt) is not None


def _trainer_or_404(db: Session, trainer_id: int) -> Trainer:
    t = db.get(Trainer, trainer_id)
    if t is None:
        raise NotFound("Trainer not found")
    return t


def create_batch(db: Session, admin: User, data) -> Batch:
    if data.start_date > data.end_date:
        raise Invalid("Start date must be on or before end date")
    if _name_taken(db, data.name):
        raise Conflict("A batch with this name already exists")
    batch = Batch(code=next_code(db, Batch.code, "BAT", 3), name=data.name.strip(),
                  course_name=data.course_name.strip(), college=data.college.strip(), start_date=data.start_date, end_date=data.end_date,
                  class_start_time=data.class_start_time, status=BatchStatus.ACTIVE)
    db.add(batch)
    db.flush()
    db.add(BatchSchedule(batch_id=batch.id, weekdays=format_weekdays(set(data.weekdays)),
                         effective_from=batch.start_date, created_by=admin.id))
    for i, tid in enumerate(dict.fromkeys(data.trainer_ids)):
        trainer = _trainer_or_404(db, tid)
        if not trainer.user.is_active:
            raise Invalid(f"{trainer.user.full_name} is deactivated and can't be assigned")
        db.add(TrainerBatch(trainer_id=tid, batch_id=batch.id, is_primary=i == 0))
    db.commit()
    return batch


def update_batch(db: Session, batch: Batch, data) -> Batch:
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "name" in changes and _name_taken(db, changes["name"], batch.id):
        raise Conflict("A batch with this name already exists")
    start = changes.get("start_date", batch.start_date)
    end = changes.get("end_date", batch.end_date)
    if start > end:
        raise Invalid("Start date must be on or before end date")
    outside = db.scalar(
        select(func.count(Attendance.id)).where(Attendance.batch_id == batch.id,
                                                or_(Attendance.date < start, Attendance.date > end))
    )
    if outside:
        raise Conflict(f"{outside} attendance mark(s) fall outside the new dates. Keep the dates around them.",
                       details={"impacted_marks": outside})
    for key, value in changes.items():
        setattr(batch, key, value.strip() if isinstance(value, str) else value)
    db.commit()
    return batch


def set_batch_status(db: Session, batch: Batch, status: BatchStatus) -> Batch:
    batch.status = status
    db.commit()
    return batch


def assign_trainer(db: Session, batch: Batch, trainer_id: int, is_primary: bool) -> None:
    trainer = _trainer_or_404(db, trainer_id)
    if not trainer.user.is_active:
        raise Invalid(f"{trainer.user.full_name} is deactivated and can't be assigned")
    link = db.scalar(select(TrainerBatch).where(TrainerBatch.batch_id == batch.id,
                                                TrainerBatch.trainer_id == trainer_id))
    if is_primary:  # only one primary per batch
        for other in db.scalars(select(TrainerBatch).where(TrainerBatch.batch_id == batch.id)):
            other.is_primary = False
    if link is None:
        db.add(TrainerBatch(trainer_id=trainer_id, batch_id=batch.id, is_primary=is_primary))
    else:
        link.is_primary = is_primary
    db.commit()


def unassign_trainer(db: Session, batch: Batch, trainer_id: int) -> None:
    link = db.scalar(select(TrainerBatch).where(TrainerBatch.batch_id == batch.id,
                                                TrainerBatch.trainer_id == trainer_id))
    if link is None:
        raise NotFound("That trainer is not assigned to this batch")
    db.delete(link)
    db.commit()


# ---------- schedules ----------

def set_schedule(db: Session, admin: User, batch: Batch, weekdays: list[int], effective_from: date,
                 confirm: bool) -> BatchSchedule:
    """Class weekdays from `effective_from` on (until a later schedule row, if any)."""
    if effective_from < batch.start_date or effective_from > batch.end_date:
        raise Invalid("The effective date must be inside the batch dates")
    new_days = frozenset(weekdays)
    schedules = schedules_for(db, batch.id)
    later = [s.effective_from for s in schedules if s.effective_from > effective_from]
    until = min(later) if later else None

    stmt = select(Attendance.date, func.count(Attendance.id)).where(
        Attendance.batch_id == batch.id, Attendance.date >= effective_from).group_by(Attendance.date)
    if until:
        stmt = stmt.where(Attendance.date < until)
    extra_days = set(db.scalars(select(Holiday.date).where(
        or_(Holiday.batch_id.is_(None), Holiday.batch_id == batch.id), Holiday.kind == DayKind.EXTRA_CLASS)))
    impacted = sum(n for d, n in db.execute(stmt) if d.weekday() not in new_days and d not in extra_days)
    if impacted and not confirm:
        raise Conflict(
            f"{impacted} existing mark(s) from {effective_from:%d %b} fall on days that would no longer be class days. "
            "They stay saved but stop counting. Send confirm=true to go ahead.",
            details={"requires_confirm": True, "impacted_marks": impacted},
        )
    row = next((s for s in schedules if s.effective_from == effective_from), None)
    if row is None:
        row = BatchSchedule(batch_id=batch.id, effective_from=effective_from, weekdays="", created_by=admin.id)
        db.add(row)
    row.weekdays = format_weekdays(new_days)
    row.created_by = admin.id
    db.commit()
    return row


def delete_schedule(db: Session, batch: Batch, schedule_id: int) -> None:
    row = db.get(BatchSchedule, schedule_id)
    if row is None or row.batch_id != batch.id:
        raise NotFound("Schedule not found")
    if len(schedules_for(db, batch.id)) == 1:
        raise Conflict("A batch needs at least one schedule. Change it instead of removing it.")
    db.delete(row)
    db.commit()


# ---------- holidays / extra class days ----------

def list_holidays(db: Session, *, year: int | None, batch_id: int | None, batch_ids: set[int] | None) -> list[dict]:
    stmt = select(Holiday, Batch.name).outerjoin(Batch, Batch.id == Holiday.batch_id).order_by(Holiday.date)
    if year:
        stmt = stmt.where(Holiday.date.between(date(year, 1, 1), date(year, 12, 31)))
    if batch_id:
        stmt = stmt.where(or_(Holiday.batch_id.is_(None), Holiday.batch_id == batch_id))
    if batch_ids is not None:  # trainer: academy-wide + own batches only
        stmt = stmt.where(or_(Holiday.batch_id.is_(None), Holiday.batch_id.in_(batch_ids)))
    return [
        {"id": h.id, "date": h.date, "name": h.name, "batch_id": h.batch_id, "kind": h.kind, "batch_name": name}
        for h, name in db.execute(stmt)
    ]


def add_holiday(db: Session, admin: User, data) -> Holiday:
    if data.batch_id is not None:
        get_batch(db, data.batch_id)
    clash = db.scalar(select(Holiday).where(
        Holiday.date == data.date,
        Holiday.batch_id.is_(None) if data.batch_id is None else Holiday.batch_id == data.batch_id,
    ))
    if clash:
        raise Conflict(f"There is already an entry on {data.date:%d %b %Y}: {clash.name}. Remove it first.")
    if data.kind == DayKind.OFF:
        stmt = select(func.count(Attendance.id)).where(Attendance.date == data.date)
        if data.batch_id is not None:
            stmt = stmt.where(Attendance.batch_id == data.batch_id)
        impacted = db.scalar(stmt) or 0
        if impacted and not data.confirm:
            raise Conflict(
                f"{impacted} existing mark(s) on {data.date:%d %b} will stop counting (they stay saved). "
                "Send confirm=true to go ahead.",
                details={"requires_confirm": True, "impacted_marks": impacted},
            )
    h = Holiday(date=data.date, name=data.name.strip(), batch_id=data.batch_id, kind=data.kind, created_by=admin.id)
    db.add(h)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise Conflict("There is already an entry on that date")
    return h


def delete_holiday(db: Session, holiday_id: int) -> None:
    h = db.get(Holiday, holiday_id)
    if h is None:
        raise NotFound("Holiday not found")
    db.delete(h)
    db.commit()
