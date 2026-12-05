"""Holidays (OFF) and extra class days (EXTRA_CLASS), academy-wide or per batch (BRD 3.5)."""
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.deps import ensure_batch_access, require_roles, trainer_batch_ids
from app.db import get_db
from app.models import Role, User
from app.schemas.admin import HolidayIn, HolidayOut
from app.services import batch_service as svc

router = APIRouter(prefix="/api/holidays", tags=["holidays & class days"])


@router.get("", response_model=list[HolidayOut])
def list_holidays(year: int | None = None, batch_id: int | None = None,
                  user: User = Depends(require_roles(Role.ADMIN, Role.TRAINER)), db: Session = Depends(get_db)):
    """Admin: all entries. Trainer: academy-wide + their own batches."""
    if batch_id is not None:
        ensure_batch_access(db, user, batch_id)
    only = trainer_batch_ids(db, user) if user.role == Role.TRAINER else None
    return svc.list_holidays(db, year=year, batch_id=batch_id, batch_ids=only)


@router.post("", response_model=HolidayOut, status_code=201)
def add_holiday(body: HolidayIn, admin: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    """kind OFF = no class; EXTRA_CLASS = class on a normally-off day. batch_id empty = academy-wide.
    409 with details.requires_confirm if existing marks would stop counting; resend with confirm=true."""
    h = svc.add_holiday(db, admin, body)
    return HolidayOut.model_validate(h).model_copy(
        update={"batch_name": svc.get_batch(db, h.batch_id).name if h.batch_id else None})


@router.delete("/{holiday_id}", status_code=204)
def delete_holiday(holiday_id: int, _: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    svc.delete_holiday(db, holiday_id)
    return Response(status_code=204)
