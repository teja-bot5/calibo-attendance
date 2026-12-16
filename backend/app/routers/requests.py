"""Requests that only an admin can act on (admin "Requests" screen).

PASSWORD_RESET comes from POST /api/auth/request-admin-reset.
OLD_DAY_MARK comes from a trainer who needs a day corrected outside their edit window.
"""
from datetime import date

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import ensure_batch_access, require_roles
from app.db import get_db
from app.models import RequestStatus, RequestType, Role, User
from app.services import request_service as svc

router = APIRouter(prefix="/api/requests", tags=["requests"])


class OldDayMarkIn(BaseModel):
    batch_id: int
    date: date
    note: str = Field(min_length=3, max_length=500, description="What needs correcting")


class ResolveIn(BaseModel):
    note: str | None = Field(default=None, max_length=500)


@router.get("")
def list_requests(status: RequestStatus | None = None, type: RequestType | None = None,
                  user: User = Depends(require_roles(Role.ADMIN, Role.TRAINER)), db: Session = Depends(get_db)):
    """Admin: every request, pending first. Trainer: only the requests they sent. ?type= narrows to one kind."""
    return svc.list_requests(db, status, requested_by=user.id if user.role == Role.TRAINER else None, type=type)


@router.post("/old-day-mark", status_code=201)
def request_old_day_mark(body: OldDayMarkIn, trainer: User = Depends(require_roles(Role.TRAINER)),
                         db: Session = Depends(get_db)):
    ensure_batch_access(db, trainer, body.batch_id)
    req = svc.request_old_day_mark(db, trainer, body.batch_id, body.date, body.note)
    return {"id": req.id, "status": req.status}


@router.post("/{request_id}/resolve")
def resolve(request_id: int, body: ResolveIn, admin: User = Depends(require_roles(Role.ADMIN)),
            db: Session = Depends(get_db)):
    """For PASSWORD_RESET the response carries temp_password ONCE; share it with the user."""
    return svc.resolve(db, admin, request_id, dismiss=False, note=body.note)


@router.post("/{request_id}/dismiss")
def dismiss(request_id: int, body: ResolveIn, admin: User = Depends(require_roles(Role.ADMIN)),
            db: Session = Depends(get_db)):
    return svc.resolve(db, admin, request_id, dismiss=True, note=body.note)
