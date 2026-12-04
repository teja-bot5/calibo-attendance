"""Which days count as working days. Used by marking, leave sync and every report."""
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Batch, Holiday
from app.services.settings_service import Rules


def academy_today() -> date:
    return datetime.now(ZoneInfo(get_settings().academy_timezone)).date()


def daterange(start: date, end: date):
    d = start
    while d <= end:
        yield d
        d += timedelta(days=1)


def holiday_dates(db: Session, batch_id: int, start: date, end: date) -> set[date]:
    rows = db.scalars(
        select(Holiday.date).where(
            Holiday.date.between(start, end),
            or_(Holiday.batch_id.is_(None), Holiday.batch_id == batch_id),
        )
    )
    return set(rows)


def working_dates(db: Session, batch: Batch, start: date, end: date, rules: Rules) -> set[date]:
    """Working days for a batch inside [start, end], clipped to the batch's own dates.

    A working day = inside batch start/end, a configured working weekday, and not a holiday.
    """
    start = max(start, batch.start_date)
    end = min(end, batch.end_date)
    if start > end:
        return set()
    off = holiday_dates(db, batch.id, start, end)
    return {d for d in daterange(start, end) if d.weekday() in rules.working_weekdays and d not in off}


def is_working_day(db: Session, batch: Batch, d: date, rules: Rules) -> bool:
    return d in working_dates(db, batch, d, d, rules)
