"""Account actions that apply to any role."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.db import get_db
from app.models import Role, User
from app.services import auth_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.post("/{user_id}/reset-password")
def admin_reset_password(user_id: int, _: User = Depends(require_roles(Role.ADMIN)), db: Session = Depends(get_db)):
    """Issue a temporary password, returned ONCE. The user must change it at next login."""
    user, password = auth_service.admin_reset_password(db, user_id)
    return {"user_id": user.id, "full_name": user.full_name, "email": user.email, "temp_password": password}
