"""Password hashing (bcrypt) and JWT access tokens."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.core.config import get_settings


def hash_password(raw: str, *, temporary: bool = False) -> str:
    """bcrypt. Temporary passwords (must be changed on first login) use fewer rounds so a
    300-row CSV import finishes in seconds, not minutes."""
    return bcrypt.hashpw(raw.encode(), bcrypt.gensalt(rounds=10 if temporary else 12)).decode()


def verify_password(raw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(raw.encode(), hashed.encode())
    except ValueError:
        return False


def create_access_token(user_id: int, role: str) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    # iat keeps sub-second precision (a JSON number may have a fraction), so a token issued just
    # before a password change in the same second is still recognised as older than the change.
    payload = {"sub": str(user_id), "role": role, "iat": now.timestamp(),
               "exp": now + timedelta(minutes=s.access_token_minutes)}
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def issued_before(payload: dict, moment: datetime | None) -> bool:
    """True if the token was issued before `moment` (e.g. the user's last password change)."""
    if moment is None:
        return False
    if moment.tzinfo is None:  # SQLite hands back naive datetimes; they are stored in UTC
        moment = moment.replace(tzinfo=timezone.utc)
    iat = payload.get("iat")
    if not isinstance(iat, (int, float)):
        return True  # no usable issue time: can't prove it is newer, so treat it as old
    return iat < moment.timestamp()


def decode_access_token(token: str) -> dict:
    s = get_settings()
    return jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
