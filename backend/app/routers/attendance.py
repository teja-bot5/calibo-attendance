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
from app.services import attendance_service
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
        db, learner_id, batch_id, start or batch.start_date, end or batch.end_date, get_rules(db)
    )
    return s.as_dict()


# TODO(Teja) — remaining attendance endpoints (BRD 3.6, 5.5):
#   GET  /api/attendance/learner/{learner_id}/calendar?month=2026-12   -> [{date, status}] + holidays, for the calendar view
#   GET  /api/attendance/batch/{batch_id}?date=...                       -> admin view, same as roster but read-only
#   GET  /api/attendance/audit?learner_id=&batch_id=&from=&to=          -> admin: attendance_audit_logs list
#   Admin correction = POST /mark with a `reason` (already supported by the service).
