"""Create the first real admin (for production, instead of demo seed data).

    DATABASE_URL=... python create_admin.py admin@calibo.academy "Full Name"

Prints a temporary password once; the admin must change it on first login.
"""
import secrets
import sys

from sqlalchemy import select

from app.core.security import hash_password
from app.db import SessionLocal
from app.models import Role, User


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    email, name = sys.argv[1].strip().lower(), sys.argv[2].strip()
    db = SessionLocal()
    if db.scalar(select(User).where(User.email == email)):
        sys.exit(f"{email} already exists")
    temp = "Calibo-" + secrets.token_urlsafe(6)
    db.add(User(email=email, password_hash=hash_password(temp), role=Role.ADMIN, full_name=name, must_change_password=True))
    db.commit()
    print(f"Admin created: {email}\nTemporary password (shown once): {temp}")


if __name__ == "__main__":
    main()
