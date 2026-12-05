"""Create the first real admin from environment variables (instead of demo seed data).

    ADMIN_EMAIL=admin@calibo.academy ADMIN_PASSWORD='...' ADMIN_NAME='Full Name' python create_admin.py

The same thing happens automatically at API startup when these variables are set and no admin
exists yet. The admin is asked to change the password on first login.
"""
from app.core.config import get_settings
from app.db import SessionLocal
from app.services.bootstrap import ensure_first_admin


def main():
    db = SessionLocal()
    try:
        print(ensure_first_admin(db, get_settings()))
    finally:
        db.close()


if __name__ == "__main__":
    main()
