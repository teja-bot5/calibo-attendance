"""Attendance API — the REFERENCE MODULE. Copy this shape for the other routers:

    thin router  ->  RBAC dependency  ->  scope check (ensure_*_access)  ->  service function
"""
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import ensure_batch_access, ensure_learner_access, get_current_user, require_roles, trainer_batch_ids
from app.db import get_db
from app.models import Batch, BatchStatus, LearnerBatch, Role, User
from app.schemas.common import BatchMini, MarkIn, MarkOut, RosterOut, SummaryOut
from app.services import attendance_service, attendance_views
from app.services.batch_service import get_batch
from app.services.people_service import get_learner
from app.services.calendar import academy_today
from app.services.settings_service import get_rules

router = APIRouter(prefix="/api/attendance", tags=["attendance"])

staff = require_roles(Role.ADMIN, Role.TRAINER)


@router.get("/my-batches", response_model=list[BatchMini])
def my_batches(user: User = Depends(staff), db: Session = Depends(get_db)):
    """Batches the caller can mark: all active batches for admin, assigned ones for a trainer."""
    stmt = select(Batch).order_by(Batch.name)
    if user.role == Role.TRAINER:
        stmt = stmt.where(Batch.id.in_(trainer_batch_ids(db, user)))
    else:
        stmt = stmt.where(Batch.status == BatchStatus.ACTIVE)
    return db.scalars(stmt).all()


@router.get("/roster", response_model=RosterOut)
def roster(
    batch_id: int,
    on: date = Query(default_factory=academy_today, alias="date"),
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    ensure_batch_access(db, user, batch_id)
    return attendance_service.get_roster(db, batch_id, on, get_rules(db))


@router.post("/mark", response_model=MarkOut)
def mark(body: MarkIn, user: User = Depends(staff), db: Session = Depends(get_db)):
    ensure_batch_access(db, user, body.batch_id)
    return attendance_service.mark_attendance(
        db, user, body.batch_id, body.date, [(e.learner_id, e.status) for e in body.entries],
        get_rules(db), reason=body.reason,
    )


@router.get("/summary/{learner_id}", response_model=SummaryOut)
def learner_summary(
    learner_id: int,
    batch_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Attendance % for one learner. Defaults: current batch, whole batch period so far."""
    ensure_learner_access(db, user, learner_id)
    if batch_id is None:
        link = db.scalar(
            select(LearnerBatch).where(LearnerBatch.learner_id == learner_id).order_by(LearnerBatch.start_date.desc())
        )
        if link is None:
            return SummaryOut(**dict.fromkeys(SummaryOut.model_fields, 0) | {"percentage": None})
        batch_id = link.batch_id
    ensure_batch_access(db, user, batch_id)
    batch = db.get(Batch, batch_id)
    s = attendance_service.learner_summary(
        db, learner_id, batch_id, start or batch.start_date, end or batch.end_date
    )
    return s.as_dict()


MONTH = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="YYYY-MM; default this month")


@router.get("/history")
def history(batch_id: int, month: str | None = MONTH, user: User = Depends(staff), db: Session = Depends(get_db)):
    """Each class day of the month for a batch: counts, and whether a trainer can still edit it."""
    ensure_batch_access(db, user, batch_id)
    return attendance_views.batch_history(db, get_batch(db, batch_id), month, get_rules(db))


@router.get("/learner/{learner_id}/calendar")
def learner_calendar(learner_id: int, month: str | None = MONTH,
                     user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Every date of the month: class day or not (and why), the mark, and any leave."""
    ensure_learner_access(db, user, learner_id)
    return attendance_views.learner_calendar(db, get_learner(db, learner_id), month)


@router.get("/audit")
def audit(learner_id: int | None = None, batch_id: int | None = None, start: date | None = None,
          end: date | None = None, _: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    """Every change to an existing mark: who, when, from what, to what, and why. Newest first, max 500."""
    return attendance_views.audit_log(db, learner_id=learner_id, batch_id=batch_id, start=start, end=end)
