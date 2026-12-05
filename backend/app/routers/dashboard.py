"""Home screen data, one endpoint per role."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import require_roles, trainer_batch_ids
from app.db import get_db
from app.models import Role, User
from app.services import dashboard_service as svc

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/admin")
def admin(_: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    """Needs you today (batches not marked yet, pending leave, pending requests), people, today by batch, month."""
    return svc.admin(db)


@router.get("/trainer")
def trainer(user: User = Depends(require_roles(Role.TRAINER)), db: Session = Depends(get_db)):
    return svc.trainer(db, user, trainer_batch_ids(db, user))


@router.get("/learner")
def learner(user: User = Depends(require_roles(Role.LEARNER)), db: Session = Depends(get_db)):
    return svc.learner(db, user)
