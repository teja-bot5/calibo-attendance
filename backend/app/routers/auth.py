from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core import rate_limit
from app.core.security import create_access_token, verify_password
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


@router.post("/login", response_model=TokenOut, responses={429: {"description": "Too many attempts"}})
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    """About 10 attempts a minute per IP and email/username, then 429."""
    rate_limit.check(request, "login", body.login)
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


@router.post("/change-password", response_model=TokenOut)
def change_password(body: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Every session opened before the change is signed out, this one included: the reply carries a
    fresh access_token for the caller to use from now on."""
    auth_service.change_password(db, user, body.current_password, body.new_password)
    return TokenOut(access_token=create_access_token(user.id, user.role.value), user=UserOut.model_validate(user))


SAME_REPLY = "If this email is registered, a reset link is on its way. It expires in {m} minutes."


@router.post("/forgot-password", responses={429: {"description": "Too many attempts"}})
def forgot_password(body: ForgotPasswordIn, request: Request, db: Session = Depends(get_db)):
    """Emails a single-use reset link. Same reply whether or not the email is registered.
    About 10 a minute per IP and email, then 429."""
    rate_limit.check(request, "forgot-password", str(body.email))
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


@router.post("/request-admin-reset", responses={429: {"description": "Too many attempts"}})
def request_admin_reset(body: AdminResetRequestIn, request: Request, db: Session = Depends(get_db)):
    """'No access to my email': the admin gets a request in Requests and issues a temporary password.
    About 10 a minute per IP and email/username, then 429."""
    rate_limit.check(request, "request-admin-reset", body.login)
    auth_service.request_admin_reset(db, body.login, body.note)
    return {"message": "If this account exists, the academy admin has been asked to reset the password."}
