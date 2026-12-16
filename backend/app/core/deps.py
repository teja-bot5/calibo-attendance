"""FastAPI dependencies: current user + role-based access control (RBAC).

Use in routers like:
    @router.get("/x")
    def x(user: User = Depends(require_roles(Role.ADMIN))): ...

Scope checks (a trainer may only touch HIS batches, a learner only HIS data) live in
`ensure_batch_access` / `ensure_learner_access` so every router enforces them the same way.
"""
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token, issued_before
from app.db import get_db
from app.models import LearnerBatch, Role, TrainerBatch, User

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not logged in")
    try:
        payload = decode_access_token(creds.credentials)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please log in again")
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account is inactive")
    if issued_before(payload, user.password_changed_at):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your password was changed. Please log in again.")
    return user


def require_roles(*roles: Role) -> Callable[..., User]:
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You don't have access to this")
        return user

    return checker


def trainer_batch_ids(db: Session, user: User) -> set[int]:
    if user.trainer is None:
        return set()
    return set(db.scalars(select(TrainerBatch.batch_id).where(TrainerBatch.trainer_id == user.trainer.id)))


def ensure_batch_access(db: Session, user: User, batch_id: int) -> None:
    """Admin: any batch. Trainer: only assigned batches. Learner: only batches they are/were in."""
    if user.role == Role.ADMIN:
        return
    if user.role == Role.TRAINER and batch_id in trainer_batch_ids(db, user):
        return
    if user.role == Role.LEARNER and user.learner is not None:
        linked = db.scalar(
            select(LearnerBatch.id).where(
                LearnerBatch.learner_id == user.learner.id, LearnerBatch.batch_id == batch_id
            )
        )
        if linked:
            return
    # 404, not 403: don't confirm to outsiders that the batch exists.
    raise HTTPException(status.HTTP_404_NOT_FOUND, "Batch not found")


def ensure_learner_access(db: Session, user: User, learner_id: int) -> None:
    """Admin: anyone. Trainer: learners who are/were in one of his batches. Learner: only self."""
    if user.role == Role.ADMIN:
        return
    if user.role == Role.LEARNER and user.learner is not None and user.learner.id == learner_id:
        return
    if user.role == Role.TRAINER:
        ids = trainer_batch_ids(db, user)
        hit = db.scalar(
            select(LearnerBatch.id).where(LearnerBatch.learner_id == learner_id, LearnerBatch.batch_id.in_(ids))
        )
        if hit:
            return
    raise HTTPException(status.HTTP_404_NOT_FOUND, "Learner not found")
