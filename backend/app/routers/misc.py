from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db import get_db
from app.models import AppSetting, Notification, Role, User
from app.schemas.common import ORM
from app.services.settings_service import DEFAULTS, get_raw, get_rules

router = APIRouter(prefix="/api", tags=["notifications & settings"])


class NotificationOut(ORM):
    id: int
    title: str
    body: str
    link: str | None
    is_read: bool
    created_at: object


@router.get("/notifications", response_model=list[NotificationOut])
def my_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(
        select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(50)
    ).all()


@router.post("/notifications/read-all", status_code=204)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id).values(is_read=True))
    db.commit()


@router.get("/settings")
def read_settings(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Everyone can read the rules (the UI shows e.g. 'you can edit until 7 Dec'); only admin can change."""
    return get_raw(db)


class SettingsIn(BaseModel):
    values: dict[str, str]


@router.put("/settings")
def write_settings(body: SettingsIn, admin: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    unknown = set(body.values) - set(DEFAULTS)
    if unknown:
        raise HTTPException(422, f"Unknown settings: {', '.join(sorted(unknown))}")
    for key, value in body.values.items():
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=value, updated_by=admin.id))
        else:
            row.value, row.updated_by = value, admin.id
    db.flush()
    try:
        get_rules(db)  # validate types before saving
    except ValueError:
        db.rollback()
        raise HTTPException(422, "One of the values has the wrong format")
    db.commit()
    return get_raw(db)
