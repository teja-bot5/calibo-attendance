"""Daily attendance: the roster for a day, marking/editing, and per-learner summaries.

Business rules implemented here (BRD 4.4 + section 10):
  * one record per learner/batch/day (DB unique constraint + upsert below)
  * only active learners assigned to the batch ON THAT DATE can be marked
  * only working days; never the future
  * ON_LEAVE is never chosen by hand — it comes from an approved leave
  * an approved-leave day cannot be overwritten by a trainer; an admin can, with a reason
  * trainers can only edit within the configured correction window; after that, admin only
  * every change to an existing mark is written to attendance_audit_logs
  * a batch that is not active is admin-only; every write to it needs a reason and is audited
"""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Attendance,
    AttendanceAudit,
    AttendanceStatus,
    AuditSource,
    Batch,
    BatchStatus,
    Learner,
    LearnerBatch,
    LeaveApplication,
    LeaveStatus,
    LeaveType,
    Role,
    User,
)
from app.services import attendance_calc
from app.services.calendar import academy_today, is_working_day, working_dates
from app.services.errors import Conflict, Forbidden, Invalid, NotFound
from app.services.settings_service import Rules

MANUAL_STATUSES = {AttendanceStatus.PRESENT, AttendanceStatus.ABSENT, AttendanceStatus.LATE}


@dataclass
class RosterRow:
    learner_id: int
    learner_code: str
    full_name: str
    email: str
    status: AttendanceStatus | None
    marked_at: datetime | None
    approved_leave_id: int | None   # full-day approved leave covering this date -> row is locked
    pending_leave_id: int | None    # leave waiting for a decision (shown as a hint)
    half_day_leave: bool            # approved half-day leave (informational)
    saved_at: datetime | None = None    # last write to this row (marked or updated)
    saved_by_name: str | None = None    # who made that write, for "Ravi saved a newer version"


def _batch_or_404(db: Session, batch_id: int) -> Batch:
    batch = db.get(Batch, batch_id)
    if batch is None:
        raise NotFound("Batch not found")
    return batch


def eligible_learners(db: Session, batch_id: int, d: date) -> list[Learner]:
    """Active learners whose assignment to this batch covers date d."""
    stmt = (
        select(Learner)
        .join(LearnerBatch, LearnerBatch.learner_id == Learner.id)
        .join(User, User.id == Learner.user_id)
        .where(
            LearnerBatch.batch_id == batch_id,
            LearnerBatch.start_date <= d,
            or_(LearnerBatch.end_date.is_(None), LearnerBatch.end_date >= d),
            User.is_active.is_(True),
        )
        .options(joinedload(Learner.user))
        .order_by(User.full_name)
    )
    return list(db.scalars(stmt).unique())


def _leaves_on(db: Session, batch_id: int, d: date, learner_ids: list[int]) -> list[LeaveApplication]:
    if not learner_ids:
        return []
    return list(
        db.scalars(
            select(LeaveApplication).where(
                LeaveApplication.batch_id == batch_id,
                LeaveApplication.learner_id.in_(learner_ids),
                LeaveApplication.status.in_([LeaveStatus.APPROVED, LeaveStatus.PENDING]),
                LeaveApplication.from_date <= d,
                LeaveApplication.to_date >= d,
            )
        )
    )


def late_after(class_start_time: str, grace_minutes: int) -> str:
    """'09:30' + 15 -> '09:45'. Shown to the trainer as a hint; the trainer always picks Late by hand."""
    h, m = (int(x) for x in class_start_time.split(":"))
    total = (h * 60 + m + grace_minutes) % (24 * 60)
    return f"{total // 60:02d}:{total % 60:02d}"


def get_roster(db: Session, batch_id: int, d: date, rules: Rules) -> dict:
    batch = _batch_or_404(db, batch_id)
    learners = eligible_learners(db, batch_id, d)
    ids = [lr.id for lr in learners]
    existing = {
        a.learner_id: a
        for a in db.scalars(select(Attendance).where(Attendance.batch_id == batch_id, Attendance.date == d))
    }
    approved_full: dict[int, int] = {}
    pending: dict[int, int] = {}
    half: set[int] = set()
    for lv in _leaves_on(db, batch_id, d, ids):
        if lv.status == LeaveStatus.APPROVED and lv.leave_type == LeaveType.FULL_DAY:
            approved_full[lv.learner_id] = lv.id
        elif lv.status == LeaveStatus.APPROVED:
            half.add(lv.learner_id)
        else:
            pending[lv.learner_id] = lv.id

    writer_ids = {uid for a in existing.values() for uid in (a.updated_by or a.marked_by,) if uid}
    writers = {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_(writer_ids)))} if writer_ids else {}

    rows = []
    for lr in learners:
        rec = existing.get(lr.id)
        status = rec.status if rec else None
        if lr.id in approved_full:
            status = AttendanceStatus.ON_LEAVE  # always reflects the approved leave, even before sync
        rows.append(
            RosterRow(
                learner_id=lr.id,
                learner_code=lr.learner_code,
                full_name=lr.user.full_name,
                email=lr.user.email,
                status=status,
                marked_at=rec.marked_at if rec else None,
                approved_leave_id=approved_full.get(lr.id),
                pending_leave_id=pending.get(lr.id),
                half_day_leave=lr.id in half,
                saved_at=(rec.updated_at or rec.marked_at) if rec else None,
                saved_by_name=writers.get(rec.updated_by or rec.marked_by) if rec else None,
            )
        )

    today = academy_today()
    return {
        "batch_id": batch.id,
        "batch_name": batch.name,
        "date": d,
        "is_working_day": is_working_day(db, batch, d),
        "is_future": d > today,
        "already_submitted": bool(existing),
        "trainer_edit_deadline": d + timedelta(days=rules.trainer_correction_window_days),
        "class_start_time": batch.class_start_time,
        "late_after": late_after(batch.class_start_time, rules.late_grace_minutes),
        "rows": rows,
    }


def mark_attendance(
    db: Session,
    actor: User,
    batch_id: int,
    d: date,
    entries: list[tuple[int, AttendanceStatus]],
    rules: Rules,
    reason: str | None = None,
) -> dict:
    """Create or update marks for one batch/day. Returns counts of what changed."""
    batch = _batch_or_404(db, batch_id)
    today = academy_today()
    is_admin = actor.role == Role.ADMIN

    if d > today:
        raise Invalid("Attendance can't be marked for a future date")
    if not is_working_day(db, batch, d):
        raise Invalid("That date is a holiday, a non-working day, or outside the batch dates")
    if batch.status != BatchStatus.ACTIVE and not is_admin:
        raise Forbidden("This batch is not active. Ask an admin to make changes.")
    if not is_admin and (today - d).days > rules.trainer_correction_window_days:
        raise Forbidden(
            f"Trainers can mark or edit attendance up to {rules.trainer_correction_window_days} days back. "
            "Ask an admin for an older correction."
        )
    if not entries:
        raise Invalid("Nothing to save")

    seen: set[int] = set()
    for learner_id, status in entries:
        if learner_id in seen:
            raise Invalid("A learner appears twice in the submission")
        seen.add(learner_id)
        if status not in MANUAL_STATUSES:
            raise Invalid("On Leave is set automatically from approved leave and can't be picked by hand")

    eligible = {lr.id: lr for lr in eligible_learners(db, batch_id, d)}
    not_eligible = [lid for lid in seen if lid not in eligible]
    if not_eligible:
        raise Invalid(
            "Some learners are inactive or were not in this batch on that date",
            details={"learner_ids": not_eligible},
        )

    approved_full = {
        lv.learner_id: lv.id
        for lv in _leaves_on(db, batch_id, d, list(seen))
        if lv.status == LeaveStatus.APPROVED and lv.leave_type == LeaveType.FULL_DAY
    }
    existing = {
        a.learner_id: a
        for a in db.scalars(
            select(Attendance).where(
                Attendance.batch_id == batch_id, Attendance.date == d, Attendance.learner_id.in_(seen)
            )
        )
    }

    # The "authorized correction process" for approved leave is: an admin revokes the leave
    # (leave_service.revoke_leave), which clears the On Leave marks. Nobody overwrites them here.
    locked = [lid for lid, _ in entries if lid in approved_full]
    if locked:
        names = [eligible[lid].user.full_name for lid in locked]
        raise Conflict(
            f"{', '.join(names)} {'is' if len(names) == 1 else 'are'} on approved leave that day. "
            "To change it, an admin has to revoke the leave first.",
            details={"learner_ids": locked},
        )
    changing_existing = any(lid in existing and existing[lid].status != st for lid, st in entries)
    if is_admin and changing_existing and not (reason and reason.strip()):
        raise Invalid("Admin corrections need a reason (it goes into the audit log)")
    # A batch that is no longer active is closed: only an admin may write to it, every write
    # (new marks included) needs a reason, and every write is audited.
    closed_batch = batch.status != BatchStatus.ACTIVE
    if closed_batch and not (reason and reason.strip()):
        raise Invalid("This batch is not active. Changes to it need a reason (it goes into the audit log)")

    now = datetime.now(timezone.utc)
    created = updated = unchanged = 0
    for learner_id, status in entries:
        rec = existing.get(learner_id)
        if rec is None:
            rec = Attendance(learner_id=learner_id, batch_id=batch_id, date=d, status=status,
                             marked_by=actor.id, marked_at=now)
            db.add(rec)
            if closed_batch:
                db.flush()
                db.add(AttendanceAudit(
                    attendance_id=rec.id, learner_id=learner_id, batch_id=batch_id, date=d, old_status=None,
                    new_status=status, source=AuditSource.ADMIN_CORRECTION, reason=reason, changed_by=actor.id,
                ))
            created += 1
            continue
        if rec.status == status:
            unchanged += 1
            continue
        db.add(AttendanceAudit(
            attendance_id=rec.id,
            learner_id=learner_id,
            batch_id=batch_id,
            date=d,
            old_status=rec.status,
            new_status=status,
            source=AuditSource.ADMIN_CORRECTION if is_admin else AuditSource.TRAINER_EDIT,
            reason=reason,
            changed_by=actor.id,
        ))
        rec.status = status
        rec.leave_id = None
        rec.updated_by = actor.id
        rec.updated_at = now
        updated += 1

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise Conflict("Someone else just saved this day. Reload and try again.")
    return {"created": created, "updated": updated, "unchanged": unchanged}


# ---------- summaries (used by dashboards + reports) ----------

@dataclass
class LearnerPeriod:
    """One learner's attendance in one batch over a period, ready for any screen or report."""
    learner: Learner
    class_days: list[date]                   # class days in the period while in this batch, up to today
    statuses: dict[date, AttendanceStatus]   # approved full-day leave already shown as ON_LEAVE
    pending_days: set[date]                  # full-day leave waiting for a decision
    half_day_dates: set[date]                # approved half-day leave (status unchanged)
    summary: attendance_calc.AttendanceSummary


def batch_period(
    db: Session, batch: Batch, start: date, end: date, learner_ids: set[int] | None = None
) -> list[LearnerPeriod]:
    """Attendance for every learner who was in `batch` at some point in [start, end].

    A fixed number of queries whatever the batch size. The ONLY place summaries are built, so
    every dashboard, report and profile agrees. end is clipped to today (no future days count).
    """
    end = min(end, batch.end_date, academy_today())
    start = max(start, batch.start_date)
    if start > end:
        start = end + timedelta(days=1)  # empty period, but still list the learners
    link_stmt = (
        select(LearnerBatch)
        .where(LearnerBatch.batch_id == batch.id, LearnerBatch.start_date <= max(start, end),
               or_(LearnerBatch.end_date.is_(None), LearnerBatch.end_date >= start))
        .options(joinedload(LearnerBatch.learner).joinedload(Learner.user))
    )
    if learner_ids is not None:
        link_stmt = link_stmt.where(LearnerBatch.learner_id.in_(learner_ids))
    links: dict[int, list[LearnerBatch]] = {}
    for link in db.scalars(link_stmt).unique():
        links.setdefault(link.learner_id, []).append(link)
    if not links:
        return []

    days = sorted(working_dates(db, batch, start, end))
    marks: dict[int, dict[date, AttendanceStatus]] = {}
    for a in db.scalars(select(Attendance).where(
            Attendance.batch_id == batch.id, Attendance.date.between(start, end),
            Attendance.learner_id.in_(links))):
        marks.setdefault(a.learner_id, {})[a.date] = a.status
    leaves = db.scalars(select(LeaveApplication).where(
        LeaveApplication.batch_id == batch.id, LeaveApplication.learner_id.in_(links),
        LeaveApplication.status.in_([LeaveStatus.APPROVED, LeaveStatus.PENDING]),
        and_(LeaveApplication.from_date <= end, LeaveApplication.to_date >= start))).all()

    out = []
    for learner_id, learner_links in links.items():
        mine = [d for d in days if any(link.covers(d) for link in learner_links)]
        mine_set = set(mine)
        statuses = dict(marks.get(learner_id, {}))
        pending: set[date] = set()
        half: set[date] = set()
        for lv in leaves:
            if lv.learner_id != learner_id:
                continue
            span = {d for d in mine if lv.from_date <= d <= lv.to_date}
            if lv.leave_type == LeaveType.HALF_DAY:
                if lv.status == LeaveStatus.APPROVED:
                    half |= span  # half-day leave never changes the day's status
            elif lv.status == LeaveStatus.APPROVED:
                statuses.update(dict.fromkeys(span, AttendanceStatus.ON_LEAVE))
            else:
                pending |= span
        statuses = {d: st for d, st in statuses.items() if d in mine_set}
        out.append(LearnerPeriod(
            learner=learner_links[0].learner, class_days=mine, statuses=statuses, pending_days=pending,
            half_day_dates=half, summary=attendance_calc.summarize(mine, statuses, pending),
        ))
    out.sort(key=lambda p: p.learner.user.full_name)
    return out


def learner_summary(
    db: Session, learner_id: int, batch_id: int, start: date, end: date
) -> attendance_calc.AttendanceSummary:
    """Attendance summary for one learner in one batch over [start, end] (end is clipped to today)."""
    batch = _batch_or_404(db, batch_id)
    periods = batch_period(db, batch, start, end, {learner_id})
    return periods[0].summary if periods else attendance_calc.summarize([], {})
