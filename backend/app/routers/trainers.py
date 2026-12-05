"""Trainer accounts (BRD 3.4). Admin only."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.db import get_db
from app.models import Role, User
from app.schemas.admin import ActiveOut, PersonCreate, PersonUpdate, TrainerCreated, TrainerOut
from app.services import people_service as svc

router = APIRouter(prefix="/api/trainers", tags=["trainers"])
admin_only = require_roles(Role.ADMIN)


@router.get("", response_model=list[TrainerOut])
def list_trainers(q: str | None = None, active: bool | None = None,
                  _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return [svc.trainer_out(db, t) for t in svc.list_trainers(db, q, active)]


@router.post("", response_model=TrainerCreated, status_code=201)
def create_trainer(body: PersonCreate, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Returns a temporary password ONCE. Share it with the trainer; they must change it at first login."""
    t, password = svc.create_trainer(db, body)
    return {"trainer": svc.trainer_out(db, t), "temp_password": password}


@router.get("/{trainer_id}", response_model=TrainerOut)
def get_trainer(trainer_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return svc.trainer_out(db, svc.get_trainer(db, trainer_id))


@router.patch("/{trainer_id}", response_model=TrainerOut)
def update_trainer(trainer_id: int, body: PersonUpdate, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    t = svc.get_trainer(db, trainer_id)
    svc.update_user(db, t.user, body)
    return svc.trainer_out(db, t)


@router.post("/{trainer_id}/activate", response_model=ActiveOut)
def activate(trainer_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    u = svc.set_active(db, svc.get_trainer(db, trainer_id).user, True)
    return {"user_id": u.id, "is_active": u.is_active}


@router.post("/{trainer_id}/deactivate", response_model=ActiveOut)
def deactivate(trainer_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """A deactivated trainer can't log in. Their batch assignments stay for history."""
    u = svc.set_active(db, svc.get_trainer(db, trainer_id).user, False)
    return {"user_id": u.id, "is_active": u.is_active}
