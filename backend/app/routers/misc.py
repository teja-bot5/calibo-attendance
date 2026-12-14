from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user, require_roles
from app.db import get_db
from app.models import AppSetting, Notification, Role, User
from app.schemas.common import ORM
from app.services.settings_service import DEFAULTS, get_raw, validate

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


def _settings_out(db: Session) -> dict[str, str]:
    """The editable rules plus `leave_approvers`, read-only: it is server config (LEAVE_APPROVERS),
    shown on the Rules screen but never written through PUT /settings."""
    return get_raw(db) | {"leave_approvers": get_settings().leave_approvers}


@router.get("/settings")
def read_settings(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Everyone can read the rules (the UI shows e.g. 'you can edit until 7 Dec'); only admin can change."""
    return _settings_out(db)


class SettingsIn(BaseModel):
    values: dict[str, str]


@router.put("/settings")
def write_settings(body: SettingsIn, admin: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    unknown = set(body.values) - set(DEFAULTS)
    if unknown:
        raise HTTPException(422, f"Unknown settings: {', '.join(sorted(unknown))}")
    try:
        validate(body.values)
    except ValueError as e:
        raise HTTPException(422, str(e))
    for key, value in body.values.items():
        value = str(int(value))
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=value, updated_by=admin.id))
        else:
            row.value, row.updated_by = value, admin.id
    db.commit()
    return _settings_out(db)
