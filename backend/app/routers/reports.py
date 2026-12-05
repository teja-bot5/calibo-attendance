"""Reports (BRD 3.8, 4.6): ?format=json (default) | csv | xlsx.

Scope: admin any batch / learner; trainer only their batches and those batches' learners;
learner only their own individual report. Out of scope -> 404.
"""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import ensure_batch_access, ensure_learner_access, get_current_user, require_roles, trainer_batch_ids
from app.db import get_db
from app.models import Batch, BatchStatus, Role, User
from app.services import report_service as rs
from app.services.batch_service import get_batch
from app.services.calendar import academy_today
from app.services.export_service import file_response
from app.services.people_service import get_learner
from app.services.settings_service import get_rules

router = APIRouter(prefix="/api/reports", tags=["reports"])
staff = require_roles(Role.ADMIN, Role.TRAINER)
Format = Literal["json", "csv", "xlsx"]
MONTH = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="YYYY-MM; default this month")


def _out(rep: dict, sheets, fmt: Format, filename: str):
    return rep if fmt == "json" else file_response(sheets(rep), fmt, filename)


@router.get("/daily")
def daily(batch_id: int, on: date = Query(default_factory=academy_today, alias="date"), format: Format = "json",
          user: User = Depends(staff), db: Session = Depends(get_db)):
    ensure_batch_access(db, user, batch_id)
    batch = get_batch(db, batch_id)
    return _out(rs.daily(db, batch, on, get_rules(db)), rs.daily_sheets, format, f"daily_{batch.code}_{on}")


@router.get("/monthly")
def monthly(batch_id: int, month: str | None = MONTH, format: Format = "json",
            user: User = Depends(staff), db: Session = Depends(get_db)):
    ensure_batch_access(db, user, batch_id)
    batch = get_batch(db, batch_id)
    rep = rs.monthly(db, batch, month)
    return _out(rep, rs.monthly_sheets, format, f"monthly_{batch.code}_{rep['month']}")


@router.get("/individual")
def individual(learner_id: int, month: str | None = MONTH, format: Format = "json",
               user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Whole history by default; one month with ?month=."""
    ensure_learner_access(db, user, learner_id)
    learner = get_learner(db, learner_id)
    rep = rs.individual(db, learner, month)
    return _out(rep, rs.individual_sheets, format, f"learner_{learner.learner_code}_{month or 'all'}")


@router.get("/batch-wise")
def batch_wise(month: str | None = MONTH, include_inactive: bool = False, format: Format = "json",
               user: User = Depends(staff), db: Session = Depends(get_db)):
    """One row per batch. Active and completed batches by default."""
    stmt = select(Batch).order_by(Batch.name)
    if not include_inactive:
        stmt = stmt.where(Batch.status != BatchStatus.INACTIVE)
    if user.role == Role.TRAINER:
        stmt = stmt.where(Batch.id.in_(trainer_batch_ids(db, user)))
    rep = rs.batch_wise(db, list(db.scalars(stmt)), month)
    return _out(rep, rs.batch_wise_sheets, format, f"batch_wise_{rep['month']}")
