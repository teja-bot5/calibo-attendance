from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, require_roles, trainer_batch_ids
from app.db import get_db
from app.models import Batch, Learner, LeaveApplication, LeaveStatus, Role, User
from app.schemas.common import LeaveDecisionIn, LeaveHistoryRow, LeaveIn, LeaveOut, LeavePreviewIn, LeaveRevokeIn
from app.services import leave_service
from app.services.calendar import working_dates
from app.services.errors import NotFound
from app.services.settings_service import get_rules

router = APIRouter(prefix="/api/leaves", tags=["leaves"])


def _out(db: Session, lv: LeaveApplication) -> LeaveOut:
    out = LeaveOut.model_validate(lv)
    out.learner_name = lv.learner.user.full_name
    batch = db.get(Batch, lv.batch_id)
    out.batch_name = batch.name
    # How many of the leave's dates are class days for this batch (Fri–Sun is 1 class day on a Mon/Wed/Fri batch)
    out.class_day_count = len(working_dates(db, batch, lv.from_date, lv.to_date))
    out.decided_by_name = lv.decider.full_name if lv.decider else None
    return out


def _visible_query(db: Session, user: User):
    stmt = select(LeaveApplication).options(joinedload(LeaveApplication.learner).joinedload(Learner.user))
    if user.role == Role.LEARNER:
        return stmt.where(LeaveApplication.learner_id == (user.learner.id if user.learner else -1))
    if user.role == Role.TRAINER:
        return stmt.where(LeaveApplication.batch_id.in_(trainer_batch_ids(db, user)))
    return stmt


@router.get("", response_model=list[LeaveOut])
def list_leaves(
    status: LeaveStatus | None = None,
    batch_id: int | None = None,
    learner_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Learner: own leaves. Trainer: his batches. Admin: everything. Filters per BRD 3.7."""
    stmt = _visible_query(db, user)
    if status:
        stmt = stmt.where(LeaveApplication.status == status)
    if batch_id:
        stmt = stmt.where(LeaveApplication.batch_id == batch_id)
    if learner_id:
        stmt = stmt.where(LeaveApplication.learner_id == learner_id)
    if start:
        stmt = stmt.where(LeaveApplication.to_date >= start)
    if end:
        stmt = stmt.where(LeaveApplication.from_date <= end)
    rows = db.scalars(stmt.order_by(LeaveApplication.submitted_at.desc()).limit(500)).unique().all()
    return [_out(db, lv) for lv in rows]


@router.post("/preview")
def preview(body: LeavePreviewIn, user: User = Depends(require_roles(Role.LEARNER)), db: Session = Depends(get_db)):
    """Class days a leave would cover, or the reason it can't be applied. Nothing is saved."""
    return leave_service.preview_leave(db, user, body.leave_type, body.from_date, body.to_date, get_rules(db))


@router.get("/{leave_id}", response_model=LeaveOut)
def get_leave(leave_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lv = db.scalar(_visible_query(db, user).where(LeaveApplication.id == leave_id))
    if lv is None:
        raise NotFound("Leave not found")
    return _out(db, lv)


@router.post("", response_model=LeaveOut, status_code=201)
def apply(body: LeaveIn, user: User = Depends(require_roles(Role.LEARNER)), db: Session = Depends(get_db)):
    lv = leave_service.apply_leave(db, user, rules=get_rules(db), **body.model_dump())
    return _out(db, lv)


@router.post("/{leave_id}/cancel", response_model=LeaveOut)
def cancel(leave_id: int, user: User = Depends(require_roles(Role.LEARNER)), db: Session = Depends(get_db)):
    return _out(db, leave_service.cancel_leave(db, user, leave_id))


@router.post("/{leave_id}/decision", response_model=LeaveOut)
def decide(
    leave_id: int,
    body: LeaveDecisionIn,
    user: User = Depends(require_roles(Role.ADMIN, Role.TRAINER)),
    db: Session = Depends(get_db),
):
    lv = leave_service.decide_leave(db, user, leave_id, approve=body.approve, remarks=body.remarks)
    return _out(db, lv)


@router.post("/{leave_id}/revoke", response_model=LeaveOut)
def revoke(
    leave_id: int, body: LeaveRevokeIn, user: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)
):
    return _out(db, leave_service.revoke_leave(db, user, leave_id, body.remarks))


@router.get("/{leave_id}/history", response_model=list[LeaveHistoryRow])
def leave_history(leave_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lv = db.scalar(_visible_query(db, user).where(LeaveApplication.id == leave_id))
    if lv is None:
        raise NotFound("Leave not found")
    return leave_service.history(lv)
