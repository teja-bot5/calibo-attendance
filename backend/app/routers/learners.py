"""Learner accounts, batch assignment, transfers and CSV import (BRD 3.4)."""
from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.core.deps import ensure_learner_access, get_current_user, require_roles, trainer_batch_ids
from app.db import get_db
from app.models import Role, User
from app.schemas.admin import (
    ActiveOut,
    AssignIn,
    BulkIdsIn,
    ImportResult,
    LearnerCreate,
    LearnerCreated,
    LearnerDetail,
    LearnerOut,
    LearnerUpdate,
    TransferIn,
)
from app.services import people_service as svc
from app.services.errors import Invalid

router = APIRouter(prefix="/api/learners", tags=["learners"])
admin_only = require_roles(Role.ADMIN)
MAX_CSV_BYTES = 1_000_000


@router.get("", response_model=list[LearnerOut])
def list_learners(batch_id: int | None = None, active: bool | None = None, q: str | None = None,
                  college: str | None = None,
                  user: User = Depends(require_roles(Role.ADMIN, Role.TRAINER)), db: Session = Depends(get_db)):
    """Admin: everyone. Trainer: learners who are or were in one of their batches."""
    only = trainer_batch_ids(db, user) if user.role == Role.TRAINER else None
    rows = svc.list_learners(db, batch_id=batch_id, active=active, q=q, college=college, only_batch_ids=only)
    return [svc.learner_out(db, lr) for lr in rows]


@router.post("", response_model=LearnerCreated, status_code=201)
def create_learner(body: LearnerCreate, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Returns a temporary password ONCE. The learner must change it at first login."""
    lr, password = svc.create_learner(db, body)
    return {"learner": svc.learner_out(db, lr), "temp_password": password}


@router.post("/import", response_model=ImportResult)
async def import_csv(file: UploadFile = File(description="CSV with columns: name, email, mobile, batch"),
                     batch_id: int | None = Form(default=None, description="Batch for rows without a batch column"),
                     _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Good rows are created (temporary passwords returned once); bad rows come back with reasons."""
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise Invalid("The file is larger than 1 MB. Split it and import in parts.")
    return svc.import_learners_csv(db, raw, batch_id)


@router.post("/bulk-deactivate")
def bulk_deactivate(body: BulkIdsIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return {"deactivated": svc.bulk_deactivate(db, body.learner_ids)}


@router.get("/{learner_id}", response_model=LearnerDetail)
def get_learner(learner_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Admin: anyone. Trainer: learners of their batches. Learner: only themselves."""
    ensure_learner_access(db, user, learner_id)
    return svc.learner_detail(db, svc.get_learner(db, learner_id))


@router.patch("/{learner_id}", response_model=LearnerDetail)
def update_learner(learner_id: int, body: LearnerUpdate, admin: User = Depends(admin_only),
                   db: Session = Depends(get_db)):
    """Profile fields, plus joining_date (moves the start of the current batch too; audit-logged)."""
    lr = svc.get_learner(db, learner_id)
    if body.joining_date is not None:
        svc.set_joining_date(db, admin, lr, body.joining_date)
    svc.update_user(db, lr.user, body, exclude=frozenset({"joining_date"}))
    return svc.learner_detail(db, lr)


@router.post("/{learner_id}/activate", response_model=ActiveOut)
def activate(learner_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    u = svc.set_active(db, svc.get_learner(db, learner_id).user, True)
    return {"user_id": u.id, "is_active": u.is_active}


@router.post("/{learner_id}/deactivate", response_model=ActiveOut)
def deactivate(learner_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """A deactivated learner can't log in and drops off the roll call. Their records stay."""
    u = svc.set_active(db, svc.get_learner(db, learner_id).user, False)
    return {"user_id": u.id, "is_active": u.is_active}


@router.post("/{learner_id}/assign", response_model=LearnerDetail)
def assign(learner_id: int, body: AssignIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """First batch for a learner who has none. 409 if they already have one (use transfer)."""
    return svc.learner_detail(db, svc.assign(db, svc.get_learner(db, learner_id), body.batch_id, body.start_date))


@router.post("/{learner_id}/transfer", response_model=LearnerDetail)
def transfer(learner_id: int, body: TransferIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Move to another batch from effective_date. Old records stay with the old batch."""
    lr = svc.get_learner(db, learner_id)
    return svc.learner_detail(db, svc.transfer(db, lr, body.to_batch_id, body.effective_date))
