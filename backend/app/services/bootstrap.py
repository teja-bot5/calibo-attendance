"""Startup checks and the first admin account (from ADMIN_EMAIL / ADMIN_PASSWORD env vars)."""
import logging

from sqlalchemy import func, inspect, select
from sqlalchemy.orm import Session

from app.core.config import DEV_JWT_SECRET, Settings
from app.core.security import hash_password
from app.models import Role, User

log = logging.getLogger("calibo")


def check_config(settings: Settings) -> None:
    """Refuse to run against a real database with the development JWT secret."""
    if settings.is_postgres and settings.jwt_secret == DEV_JWT_SECRET:
        raise RuntimeError("JWT_SECRET is not set. Set a long random value before running against PostgreSQL.")
    if settings.is_postgres and len(settings.jwt_secret) < 32:
        raise RuntimeError("JWT_SECRET is too short. Use at least 32 random characters.")


def ensure_first_admin(db: Session, settings: Settings) -> str:
    """Create the first admin from env vars if no admin exists yet. Returns what happened.

    The password is taken from ADMIN_PASSWORD, hashed, and never logged. The admin is asked to
    change it on first login.
    """
    if not inspect(db.get_bind()).has_table("users"):
        return "skipped: tables missing (run `alembic upgrade head`)"
    if db.scalar(select(User.id).where(User.role == Role.ADMIN).limit(1)):
        return "skipped: an admin already exists"
    email = settings.admin_email.strip().lower()
    if not email or not settings.admin_password:
        return "skipped: ADMIN_EMAIL / ADMIN_PASSWORD not set"
    if len(settings.admin_password) < 8:
        raise RuntimeError("ADMIN_PASSWORD must be at least 8 characters")
    if db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise RuntimeError(f"{email} already exists but is not an admin")
    db.add(User(email=email, password_hash=hash_password(settings.admin_password), role=Role.ADMIN,
                full_name=settings.admin_name.strip() or "Academy Admin", must_change_password=True))
    db.commit()
    return f"created admin {email}"
