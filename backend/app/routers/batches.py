"""Batches, the trainers on them, and their class-day schedules (BRD 3.3)."""
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.deps import ensure_batch_access, require_roles, trainer_batch_ids
from app.db import get_db
from app.models import BatchStatus, Role, User
from app.schemas.admin import (
    BatchCreate,
    BatchDetail,
    BatchOut,
    BatchStatusIn,
    BatchUpdate,
    ScheduleIn,
    ScheduleOut,
    TrainerAssignIn,
)
from app.services import batch_service as svc
from app.services import cron_service
from app.services.calendar import schedules_for

router = APIRouter(prefix="/api/batches", tags=["batches"])
admin_only = require_roles(Role.ADMIN)
staff = require_roles(Role.ADMIN, Role.TRAINER)


@router.get("", response_model=list[BatchOut])
def list_batches(status: BatchStatus | None = None, q: str | None = None, college: str | None = None,
                 user: User = Depends(staff), db: Session = Depends(get_db)):
    """Admin: every batch. Trainer: only the batches they are assigned to. ?college= narrows to one college."""
    only = trainer_batch_ids(db, user) if user.role == Role.TRAINER else None
    return [svc.batch_out(db, b) for b in svc.list_batches(db, status=status, q=q, only_ids=only, college=college)]


@router.post("", response_model=BatchDetail, status_code=201)
def create_batch(body: BatchCreate, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    return svc.batch_detail(db, svc.create_batch(db, admin, body))


@router.get("/{batch_id}", response_model=BatchDetail)
def get_batch(batch_id: int, user: User = Depends(staff), db: Session = Depends(get_db)):
    ensure_batch_access(db, user, batch_id)
    return svc.batch_detail(db, svc.get_batch(db, batch_id))


@router.patch("/{batch_id}", response_model=BatchDetail)
def update_batch(batch_id: int, body: BatchUpdate, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return svc.batch_detail(db, svc.update_batch(db, svc.get_batch(db, batch_id), body))


@router.post("/{batch_id}/status", response_model=BatchOut)
def set_status(batch_id: int, body: BatchStatusIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """ACTIVE | COMPLETED | INACTIVE. Trainers can't mark a batch that isn't active."""
    return svc.batch_out(db, svc.set_batch_status(db, svc.get_batch(db, batch_id), body.status))


@router.post("/{batch_id}/nudge")
def nudge(batch_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Admin: remind the batch's trainers that today's roll call isn't done (once a day per trainer).
    409 when there's nothing to nudge: batch not active, no class today, or everyone is marked."""
    return cron_service.nudge_batch(db, svc.get_batch(db, batch_id))


@router.post("/{batch_id}/trainers", response_model=BatchDetail)
def assign_trainer(batch_id: int, body: TrainerAssignIn, _: User = Depends(admin_only),
                   db: Session = Depends(get_db)):
    """Add a trainer (a batch can have several; any of them can mark). is_primary moves the primary flag."""
    batch = svc.get_batch(db, batch_id)
    svc.assign_trainer(db, batch, body.trainer_id, body.is_primary)
    return svc.batch_detail(db, batch)


@router.delete("/{batch_id}/trainers/{trainer_id}", status_code=204)
def unassign_trainer(batch_id: int, trainer_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    svc.unassign_trainer(db, svc.get_batch(db, batch_id), trainer_id)
    return Response(status_code=204)


@router.get("/{batch_id}/schedules", response_model=list[ScheduleOut])
def list_schedules(batch_id: int, user: User = Depends(staff), db: Session = Depends(get_db)):
    ensure_batch_access(db, user, batch_id)
    svc.get_batch(db, batch_id)
    return [svc.schedule_out(s) for s in schedules_for(db, batch_id)]


@router.post("/{batch_id}/schedules", response_model=ScheduleOut)
def set_schedule(batch_id: int, body: ScheduleIn, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Class weekdays (Mon=0 ... Sun=6) from effective_from on. Same date again = replace that row.
    409 with details.requires_confirm if existing marks would stop counting; resend with confirm=true."""
    batch = svc.get_batch(db, batch_id)
    return svc.schedule_out(svc.set_schedule(db, admin, batch, body.weekdays, body.effective_from, body.confirm))


@router.delete("/{batch_id}/schedules/{schedule_id}", status_code=204)
def delete_schedule(batch_id: int, schedule_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    svc.delete_schedule(db, svc.get_batch(db, batch_id), schedule_id)
    return Response(status_code=204)
