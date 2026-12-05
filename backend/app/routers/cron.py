"""Endpoints called by a scheduler, not by people. Protected by the CRON_SECRET header."""
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db import get_db
from app.services import cron_service

router = APIRouter(prefix="/api/cron", tags=["cron"])


def require_cron_secret(x_cron_secret: str | None = Header(default=None)) -> None:
    expected = get_settings().cron_secret
    if not expected:
        raise HTTPException(404, "Not found")  # disabled until CRON_SECRET is set
    if not x_cron_secret or not secrets.compare_digest(x_cron_secret, expected):
        raise HTTPException(401, "Wrong or missing X-Cron-Secret header")


@router.post("/unmarked-check", dependencies=[Depends(require_cron_secret)])
def unmarked_check(db: Session = Depends(get_db)):
    """Schedule daily at 11:05 IST (05:35 UTC). Before 11:00 IST it does nothing; repeat calls never re-notify."""
    return cron_service.unmarked_check(db)
