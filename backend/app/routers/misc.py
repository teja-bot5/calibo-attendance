from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db import get_db
from app.models import Notification, Role, User
from app.schemas.common import ORM
from app.services.settings_service import get_raw, save

router = APIRouter(prefix="/api", tags=["notifications & settings"])


class NotificationOut(ORM):
    id: int
    kind: str
    title: str
    body: str
    link: str | None
    is_read: bool
    created_at: object


@router.get("/notifications", response_model=list[NotificationOut])
def my_notifications(unread_only: bool = False, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    return db.scalars(stmt.order_by(Notification.created_at.desc(), Notification.id.desc()).limit(50)).all()


@router.get("/notifications/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id,
                                                            Notification.is_read.is_(False)))
    return {"unread": n}


@router.post("/notifications/{notification_id}/read", status_code=204)
def read_one(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.id:  # someone else's notification looks the same as a missing one
        raise HTTPException(404, "Notification not found")
    n.is_read = True
    db.commit()


@router.post("/notifications/read-all", status_code=204)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id).values(is_read=True))
    db.commit()


@router.get("/settings")
def read_settings(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Everyone can read the rules (the UI shows e.g. 'you can edit until 7 Dec'); only admin can change.
    Includes leave_approvers (trainer | admin | both); LEAVE_APPROVERS is only its default."""
    return get_raw(db)


class SettingsIn(BaseModel):
    values: dict[str, str]


def _save(db: Session, admin: User, values: dict) -> dict[str, str]:
    try:
        return save(db, admin.id, {k: str(v) for k, v in values.items()})
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.put("/settings")
def write_settings(body: SettingsIn, admin: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    """Body: {"values": {"late_grace_minutes": "10", ...}}. Only the keys sent change."""
    return _save(db, admin, body.values)


@router.patch("/settings")
def patch_settings(body: dict = Body(examples=[{"leave_approvers": "admin", "late_grace_minutes": 10}]),
                   admin: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    """Body: the keys to change, e.g. {"leave_approvers": "admin"} (the PUT shape {"values": {...}} works too).
    Returns every rule."""
    values = body["values"] if set(body) == {"values"} and isinstance(body["values"], dict) else body
    if any(not isinstance(v, (str, int)) or isinstance(v, bool) for v in values.values()):
        raise HTTPException(422, "Each setting must be a string or a whole number")
    return _save(db, admin, values)
