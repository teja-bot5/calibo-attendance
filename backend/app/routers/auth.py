from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db import get_db
from app.models import User
from app.schemas.common import (
    AdminResetRequestIn,
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    ResetPasswordIn,
    TokenOut,
    UserOut,
)
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    ident = body.login.strip().lower()
    user = db.scalar(select(User).where(or_(func.lower(User.email) == ident, func.lower(User.username) == ident)))
    # Same message for "no such user" and "wrong password" so emails can't be probed.
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email/username or password")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account is deactivated. Contact the academy admin.")
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    return TokenOut(access_token=create_access_token(user.id, user.role.value), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password", status_code=204)
def change_password(body: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is wrong")
    if body.current_password == body.new_password:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "New password must be different")
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    db.commit()


SAME_REPLY = "If this email is registered, a reset link is on its way. It expires in {m} minutes."


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordIn, db: Session = Depends(get_db)):
    """Emails a single-use reset link. Same reply whether or not the email is registered."""
    auth_service.request_reset_link(db, body.email)
    return {"message": SAME_REPLY.format(m=get_settings().reset_token_minutes)}


@router.get("/reset-password/check")
def check_reset_link(token: str, db: Session = Depends(get_db)):
    """Lets the reset screen say "this link has expired" before the user types a new password."""
    auth_service.check_reset_token(db, token)
    return {"valid": True}


@router.post("/reset-password", status_code=204)
def reset_password(body: ResetPasswordIn, db: Session = Depends(get_db)):
    auth_service.reset_with_token(db, body.token, body.new_password)


@router.post("/request-admin-reset")
def request_admin_reset(body: AdminResetRequestIn, db: Session = Depends(get_db)):
    """'No access to my email': the admin gets a request in Requests and issues a temporary password."""
    auth_service.request_admin_reset(db, body.login, body.note)
    return {"message": "If this account exists, the academy admin has been asked to reset the password."}
