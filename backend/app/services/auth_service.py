"""Password reset: by email link (self-service) or by an admin (temporary password).

Email link rules:
  * the reply is the same whether or not the email is registered (no account probing)
  * the token is random, only its SHA-256 is stored, it works once and expires
    after RESET_TOKEN_MINUTES
  * using it invalidates every other open link for that user
Any password change or reset also signs out every session opened before it (users.password_changed_at).
"""
import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.models import AdminRequest, PasswordResetToken, RequestStatus, RequestType, Role, User
from app.services import mailer
from app.services.errors import BadRequest, Forbidden, Invalid, NotFound
from app.services.notify import notify
from app.services.people_service import temp_password

log = logging.getLogger("calibo.auth")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)  # SQLite returns naive datetimes


def request_reset_link(db: Session, email: str) -> None:
    s = get_settings()
    user = db.scalar(select(User).where(func.lower(User.email) == email.strip().lower()))
    if user is None or not user.is_active:
        return
    token = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(user_id=user.id, token_hash=_hash(token),
                              expires_at=_now() + timedelta(minutes=s.reset_token_minutes)))
    db.commit()
    link = f"{s.app_url.rstrip('/')}/reset-password?token={token}"
    try:
        mailer.send_email(
            user.email, "Reset your Calibo Attendance password",
            f"Hi {user.full_name},\n\nUse this link to set a new password. It works once and expires in "
            f"{s.reset_token_minutes} minutes:\n\n{link}\n\nIf you didn't ask for this, ignore this email.",
        )
    except (mailer.MailError, OSError):
        # Same reply either way (no account probing); the admin can still reset the password by hand.
        log.exception("Password reset email to user %s failed", user.id)


def _valid_token(db: Session, token: str) -> PasswordResetToken:
    row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == _hash(token)))
    if row is None or row.used_at is not None or _aware(row.expires_at) <= _now():
        raise Invalid("This reset link has expired or was already used. Ask for a new one.")
    return row


def check_reset_token(db: Session, token: str) -> None:
    _valid_token(db, token)


def reset_with_token(db: Session, token: str, new_password: str) -> User:
    row = _valid_token(db, token)
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise Forbidden("This account is deactivated. Contact the academy admin.")
    set_password(user, new_password)
    db.execute(update(PasswordResetToken)
               .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
               .values(used_at=_now()))
    db.commit()
    return user


def admin_reset_password(db: Session, user_id: int) -> tuple[User, str]:
    """Issue a temporary password (shown once to the admin). The user must change it at next login."""
    user = db.get(User, user_id)
    if user is None:
        raise NotFound("User not found")
    password = temp_password()
    set_password(user, password, temporary=True)
    db.commit()
    return user, password


def set_password(user: User, raw: str, *, temporary: bool = False) -> None:
    """Every password change or reset goes through here. Stamping password_changed_at signs out every
    session that was open before it (core/deps.py refuses tokens issued earlier). Caller commits."""
    user.password_hash = hash_password(raw, temporary=temporary)
    user.must_change_password = temporary
    user.password_changed_at = _now()


def change_password(db: Session, user: User, current: str, new: str) -> None:
    """The signed-in user changes their own password. Raises Invalid (400) on a wrong/same password."""
    if not verify_password(current, user.password_hash):
        raise BadRequest("Current password is wrong")
    if current == new:
        raise BadRequest("New password must be different")
    set_password(user, new)
    db.commit()


def request_admin_reset(db: Session, identifier: str, note: str | None) -> None:
    """'No access to my email': queue a request for the admin. Same reply whether or not the user exists."""
    ident = identifier.strip().lower()
    user = db.scalar(select(User).where(or_(func.lower(User.email) == ident, func.lower(User.username) == ident)))
    if user is None or not user.is_active:
        return
    already = db.scalar(select(AdminRequest.id).where(
        AdminRequest.type == RequestType.PASSWORD_RESET, AdminRequest.target_user_id == user.id,
        AdminRequest.status == RequestStatus.PENDING))
    if already:
        return
    db.add(AdminRequest(type=RequestType.PASSWORD_RESET, requested_by=user.id, target_user_id=user.id,
                        note=(note or "").strip()[:500] or None))
    for admin_id in db.scalars(select(User.id).where(User.role == Role.ADMIN, User.is_active.is_(True))):
        notify(db, admin_id, f"Password reset asked by {user.full_name}",
               "Issue a temporary password from Requests.", "/admin/requests?type=PASSWORD_RESET",
               kind="PASSWORD_RESET_REQUESTED")
    db.commit()
