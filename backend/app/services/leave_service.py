"""Leave workflow: apply -> (cancel | approve | reject) -> (revoke, admin only).

Rules (BRD 4.5, 5.3, 5.4, section 10):
  * only authenticated, active learners with an active batch can apply
  * no overlap with the learner's own pending/approved leave
  * past dates only within the admin-configured window
  * half-day leave is a single date
  * learners can cancel only PENDING leave; approved/rejected can't be modified by them
  * approver comes from the leave_approvers setting (default: env LEAVE_APPROVERS): trainer | admin | both.
    A trainer may only decide leave for a batch they are assigned to (other batch -> 404).
  * approving a FULL_DAY leave writes On Leave into attendance for every working day it covers
  * revoking an approved leave (admin, status REVOKED) clears those On Leave marks again — the
    "authorized correction process" for an approved-leave day
  * every step lands in leave_approvals; the learner gets a notification on each decision
"""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Attendance,
    AttendanceAudit,
    AttendanceStatus,
    AuditSource,
    Batch,
    LearnerBatch,
    LeaveAction,
    LeaveActionType,
    LeaveApplication,
    LeaveStatus,
    LeaveHalf,
    LeaveType,
    Role,
    TrainerBatch,
    User,
)
from app.services.calendar import academy_today, working_dates
from app.services.errors import Conflict, Forbidden, Invalid, NotFound, ServiceError
from app.services.notify import notify
from app.services.settings_service import Rules, leave_approvers


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _fmt(d: date) -> str:
    return d.strftime("%d %b")


def _span(lv: LeaveApplication) -> str:
    return _fmt(lv.from_date) if lv.from_date == lv.to_date else f"{_fmt(lv.from_date)} – {_fmt(lv.to_date)}"


def _overlapping(db: Session, learner_id: int, start: date, end: date, statuses, exclude_id: int | None = None):
    stmt = select(LeaveApplication).where(
        LeaveApplication.learner_id == learner_id,
        LeaveApplication.status.in_(statuses),
        LeaveApplication.from_date <= end,
        LeaveApplication.to_date >= start,
    )
    if exclude_id is not None:
        stmt = stmt.where(LeaveApplication.id != exclude_id)
    return db.scalars(stmt).first()


def _batch_trainer_user_ids(db: Session, batch_id: int) -> list[int]:
    """Active trainers assigned to the batch (a deactivated trainer can't log in to decide)."""
    from app.models import Trainer

    return list(
        db.scalars(
            select(Trainer.user_id)
            .join(TrainerBatch, TrainerBatch.trainer_id == Trainer.id)
            .join(User, User.id == Trainer.user_id)
            .where(TrainerBatch.batch_id == batch_id, User.is_active.is_(True))
        )
    )


def _admin_user_ids(db: Session) -> list[int]:
    return list(db.scalars(select(User.id).where(User.role == Role.ADMIN, User.is_active.is_(True))))


def check_dates(
    db: Session, learner_user: User, leave_type: LeaveType, from_date: date, to_date: date, rules: Rules
) -> tuple[Batch, set[date]]:
    """Every date rule for a leave application. Returns (batch, class days covered). Raises on the first problem."""
    learner = learner_user.learner
    if learner is None or not learner_user.is_active:
        raise Forbidden("Only active learners can apply for leave")
    link = db.scalar(
        select(LearnerBatch).where(LearnerBatch.learner_id == learner.id, LearnerBatch.end_date.is_(None))
    )
    if link is None:
        raise Invalid("You're not in an active batch yet, so leave can't be applied")
    batch = db.get(Batch, link.batch_id)
    if from_date > to_date:
        raise Invalid("From date must be on or before To date")
    if leave_type == LeaveType.HALF_DAY and from_date != to_date:
        raise Invalid("A half-day leave is for a single date")
    today = academy_today()
    earliest = today - timedelta(days=rules.past_leave_days_allowed)
    if from_date < earliest:
        if rules.past_leave_days_allowed == 0:
            raise Invalid("Leave can't start in the past. Pick today or a later date.")
        raise Invalid(f"Leave can start at most {rules.past_leave_days_allowed} day(s) back, "
                      f"so the earliest start date is {earliest:%d %b %Y}.")
    if from_date < max(batch.start_date, link.start_date) or to_date > batch.end_date:
        raise Invalid(f"Leave must be within your batch dates ({_fmt(batch.start_date)} – {_fmt(batch.end_date)})")
    days = working_dates(db, batch, from_date, to_date)
    if not days:
        raise Invalid("Those dates are all holidays or non-working days, so no leave is needed")
    clash = _overlapping(db, learner.id, from_date, to_date, [LeaveStatus.PENDING, LeaveStatus.APPROVED])
    if clash:
        word = clash.status.value.lower()  # "pending" / "approved"
        raise Conflict(f"You already have {'an' if word[0] in 'aeiou' else 'a'} {word} leave for {_span(clash)}")
    return batch, days


def preview_leave(
    db: Session, learner_user: User, leave_type: LeaveType, from_date: date, to_date: date, rules: Rules
) -> dict:
    """What the leave form shows before submitting: class days covered, or why it can't be applied."""
    try:
        _, days = check_dates(db, learner_user, leave_type, from_date, to_date, rules)
    except ServiceError as e:
        return {"ok": False, "problem": e.message, "class_days": [], "class_day_count": 0}
    return {"ok": True, "problem": None, "class_days": sorted(days), "class_day_count": len(days)}


def apply_leave(
    db: Session,
    learner_user: User,
    *,
    leave_type: LeaveType,
    from_date: date,
    to_date: date,
    reason: str,
    document_url: str | None,
    rules: Rules,
    half: LeaveHalf | None = None,
) -> LeaveApplication:
    reason = (reason or "").strip()
    if len(reason) < 5:
        raise Invalid("Please write a short reason (at least 5 characters)")
    batch, _ = check_dates(db, learner_user, leave_type, from_date, to_date, rules)
    if leave_type == LeaveType.HALF_DAY and half is None:
        raise Invalid("Choose which half of the day: first half or second half")
    if leave_type == LeaveType.FULL_DAY and half is not None:
        raise Invalid("Only a half-day leave has a first or second half")
    learner = learner_user.learner

    lv = LeaveApplication(
        learner_id=learner.id, batch_id=batch.id, leave_type=leave_type, half=half, from_date=from_date,
        to_date=to_date, reason=reason, document_url=document_url,
    )
    db.add(lv)
    db.flush()
    db.add(LeaveAction(leave_id=lv.id, action=LeaveActionType.SUBMITTED, actor_id=learner_user.id))

    for uid in approver_user_ids(db, batch.id):
        notify(db, uid, "New leave request", f"{learner_user.full_name} · {batch.name} · {_span(lv)}",
               f"/leaves/{lv.id}", kind="LEAVE_SUBMITTED")
    db.commit()
    return lv


def cancel_leave(db: Session, learner_user: User, leave_id: int) -> LeaveApplication:
    lv = db.get(LeaveApplication, leave_id)
    if lv is None or learner_user.learner is None or lv.learner_id != learner_user.learner.id:
        raise NotFound("Leave not found")
    if lv.status != LeaveStatus.PENDING:
        raise Conflict("Only pending leave can be cancelled")
    lv.status = LeaveStatus.CANCELLED
    db.add(LeaveAction(leave_id=lv.id, action=LeaveActionType.CANCELLED, actor_id=learner_user.id))
    db.commit()
    return lv


def approver_user_ids(db: Session, batch_id: int) -> list[int]:
    """Who gets told about a new leave, per the leave_approvers setting. In trainer mode a batch with no
    trainer falls back to admins, so a request is never left with nobody to see it."""
    mode = leave_approvers(db)
    trainers = _batch_trainer_user_ids(db, batch_id) if mode in ("trainer", "both") else []
    admins = _admin_user_ids(db) if mode in ("admin", "both") or not trainers else []
    return list(dict.fromkeys(trainers + admins))


def assert_can_decide(db: Session, actor: User, lv: LeaveApplication) -> None:
    """The leave_approvers setting decides who may approve/reject. Out-of-scope trainer -> 404 (don't leak)."""
    mode = leave_approvers(db)
    if actor.role == Role.TRAINER:
        assigned = actor.trainer is not None and db.scalar(
            select(TrainerBatch.id).where(TrainerBatch.trainer_id == actor.trainer.id,
                                          TrainerBatch.batch_id == lv.batch_id)
        )
        if not assigned:
            raise NotFound("Leave not found")
        if mode == "admin":
            raise Forbidden("Leave decisions are made by an admin at this academy")
        return
    if actor.role == Role.ADMIN:
        # Trainer-only mode still lets an admin decide when the batch has no active trainer,
        # so a leave is never stuck with nobody able to decide it.
        if mode == "trainer" and _batch_trainer_user_ids(db, lv.batch_id):
            raise Forbidden("Leave decisions are made by the batch trainer at this academy")
        return
    raise NotFound("Leave not found")


def decide_leave(
    db: Session, actor: User, leave_id: int, *, approve: bool, remarks: str | None
) -> LeaveApplication:
    lv = db.get(LeaveApplication, leave_id)
    if lv is None:
        raise NotFound("Leave not found")
    assert_can_decide(db, actor, lv)
    if lv.status != LeaveStatus.PENDING:
        raise Conflict(f"This leave is already {lv.status.value.lower()}")
    if not approve and not (remarks and remarks.strip()):
        raise Invalid("Please add a remark when rejecting, so the learner knows why")
    if approve and _overlapping(db, lv.learner_id, lv.from_date, lv.to_date, [LeaveStatus.APPROVED], lv.id):
        raise Conflict("This overlaps another approved leave of the same learner")

    lv.status = LeaveStatus.APPROVED if approve else LeaveStatus.REJECTED
    lv.decided_by = actor.id
    lv.decided_at = _now()
    lv.decision_remarks = (remarks or "").strip() or None
    db.add(LeaveAction(
        leave_id=lv.id,
        action=LeaveActionType.APPROVED if approve else LeaveActionType.REJECTED,
        actor_id=actor.id,
        remarks=lv.decision_remarks,
    ))
    if approve and lv.leave_type == LeaveType.FULL_DAY:
        sync_leave_to_attendance(db, lv, actor)

    word = "approved" if approve else "rejected"
    notify(db, lv.learner.user_id, f"Leave {word}",
           f"{_span(lv)} · by {actor.full_name}" + (f" · “{lv.decision_remarks}”" if lv.decision_remarks else ""),
           f"/learner/leaves/{lv.id}", kind=f"LEAVE_{word.upper()}")
    db.commit()
    return lv


def sync_leave_to_attendance(db: Session, lv: LeaveApplication, actor: User) -> int:
    """Write On Leave for every working day the leave covers (up to the batch end). Caller commits."""
    batch = db.get(Batch, lv.batch_id)
    days = working_dates(db, batch, lv.from_date, lv.to_date)
    existing = {
        a.date: a
        for a in db.scalars(
            select(Attendance).where(
                Attendance.learner_id == lv.learner_id,
                Attendance.batch_id == lv.batch_id,
                Attendance.date.between(lv.from_date, lv.to_date),
            )
        )
    }
    now = _now()
    for d in sorted(days):
        rec = existing.get(d)
        if rec is None:
            db.add(Attendance(learner_id=lv.learner_id, batch_id=lv.batch_id, date=d,
                              status=AttendanceStatus.ON_LEAVE, leave_id=lv.id, marked_by=actor.id, marked_at=now))
        elif rec.status != AttendanceStatus.ON_LEAVE or rec.leave_id != lv.id:
            db.add(AttendanceAudit(
                attendance_id=rec.id, learner_id=lv.learner_id, batch_id=lv.batch_id, date=d,
                old_status=rec.status, new_status=AttendanceStatus.ON_LEAVE, source=AuditSource.LEAVE_SYNC,
                reason=f"Leave #{lv.id} approved", changed_by=actor.id,
            ))
            rec.status = AttendanceStatus.ON_LEAVE
            rec.leave_id = lv.id
            rec.updated_by = actor.id
            rec.updated_at = now
    return len(days)


def revoke_leave(db: Session, admin: User, leave_id: int, remarks: str) -> LeaveApplication:
    """Admin-only: undo an approved leave. Its On Leave marks are cleared (and audited);
    those days become 'not marked' so the trainer/admin can mark them properly."""
    if admin.role != Role.ADMIN:
        raise Forbidden("Only an admin can revoke an approved leave")
    if not (remarks and remarks.strip()):
        raise Invalid("A reason is required to revoke a leave")
    lv = db.get(LeaveApplication, leave_id)
    if lv is None:
        raise NotFound("Leave not found")
    if lv.status != LeaveStatus.APPROVED:
        raise Conflict("Only approved leave can be revoked")

    for rec in db.scalars(select(Attendance).where(Attendance.leave_id == lv.id)).all():
        db.add(AttendanceAudit(
            attendance_id=None, learner_id=rec.learner_id, batch_id=rec.batch_id, date=rec.date,
            old_status=rec.status, new_status=None, source=AuditSource.LEAVE_SYNC,
            reason=f"Leave #{lv.id} revoked: {remarks.strip()}", changed_by=admin.id,
        ))
        db.delete(rec)

    lv.status = LeaveStatus.REVOKED
    lv.revoked_by = admin.id
    lv.revoked_at = _now()
    lv.revoke_reason = remarks.strip()
    db.add(LeaveAction(leave_id=lv.id, action=LeaveActionType.REVOKED, actor_id=admin.id, remarks=remarks.strip()))
    notify(db, lv.learner.user_id, "Approved leave revoked", f"{_span(lv)} · {remarks.strip()}",
           f"/learner/leaves/{lv.id}", kind="LEAVE_REVOKED")
    db.commit()
    return lv


def history(lv: LeaveApplication) -> list[dict]:
    """The leave's timeline: submitted, approved/rejected, cancelled, revoked."""
    return [
        {"action": a.action, "actor_name": a.actor.full_name if a.actor else None, "remarks": a.remarks,
         "at": a.created_at}
        for a in lv.actions
    ]
