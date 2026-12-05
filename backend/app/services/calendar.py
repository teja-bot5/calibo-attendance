"""Which days are class days for a batch. Used by marking, leave sync, the cron check and every report.

A date is a class day for a batch when ALL of:
  1. it is inside the batch's start/end dates, and
  2. either it is an EXTRA_CLASS day for the batch (or academy-wide),
     or it is one of the batch's class weekdays ON THAT DATE and not an OFF day.

Class weekdays come from batch_schedules: the row with the latest effective_from <= date wins.
Dates before the first row use the first row; a batch with no rows uses Mon-Sat.
A batch-specific OFF/EXTRA_CLASS entry overrides an academy-wide one on the same date.
"""
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Batch, BatchSchedule, DayKind, Holiday

DEFAULT_WEEKDAYS = frozenset({0, 1, 2, 3, 4, 5})  # Mon-Sat
WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def academy_now() -> datetime:
    return datetime.now(ZoneInfo(get_settings().academy_timezone))


def academy_today() -> date:
    return academy_now().date()


def daterange(start: date, end: date):
    d = start
    while d <= end:
        yield d
        d += timedelta(days=1)


def month_bounds(month: str | None) -> tuple[date, date]:
    """'2026-12' -> (1 Dec, 31 Dec). None -> the current academy month."""
    if month is None:
        today = academy_today()
        y, m = today.year, today.month
    else:
        try:
            y, m = (int(x) for x in month.split("-"))
            date(y, m, 1)
        except ValueError:
            raise ValueError("Month must look like 2026-12") from None
    return date(y, m, 1), date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)


def parse_weekdays(raw: str | list[int]) -> frozenset[int]:
    """'0,1,2' or [0,1,2] -> frozenset. Raises ValueError for anything outside 0-6 or an empty set."""
    items = raw if isinstance(raw, list) else [x for x in str(raw).split(",") if x.strip()]
    days = frozenset(int(x) for x in items)
    if not days or any(d < 0 or d > 6 for d in days):
        raise ValueError("Weekdays must be numbers 0 (Mon) to 6 (Sun), at least one")
    return days


def format_weekdays(days: frozenset[int] | set[int]) -> str:
    return ",".join(str(d) for d in sorted(days))


@dataclass(frozen=True)
class DayInfo:
    date: date
    is_class_day: bool
    reason: str | None        # why it is not a class day ("Holiday: Diwali", "Not a class weekday", ...)
    holiday_name: str | None  # name of the OFF or EXTRA_CLASS entry, if any
    is_extra_class: bool


def schedules_for(db: Session, batch_id: int) -> list[BatchSchedule]:
    return list(db.scalars(
        select(BatchSchedule).where(BatchSchedule.batch_id == batch_id).order_by(BatchSchedule.effective_from)
    ))


def weekdays_on(schedules: list[BatchSchedule], d: date) -> frozenset[int]:
    if not schedules:
        return DEFAULT_WEEKDAYS
    chosen = schedules[0].weekday_set
    for s in schedules:
        if s.effective_from <= d:
            chosen = s.weekday_set
        else:
            break
    return chosen


def exceptions_for(db: Session, batch_id: int, start: date, end: date) -> dict[date, Holiday]:
    """OFF / EXTRA_CLASS entries that apply to this batch, batch-specific winning over academy-wide."""
    rows = db.scalars(
        select(Holiday).where(
            Holiday.date.between(start, end),
            or_(Holiday.batch_id.is_(None), Holiday.batch_id == batch_id),
        )
    )
    out: dict[date, Holiday] = {}
    for h in rows:
        if h.date not in out or h.batch_id is not None:
            out[h.date] = h
    return out


def resolve_days(db: Session, batch: Batch, start: date, end: date) -> dict[date, DayInfo]:
    """DayInfo for every date in [start, end] (not clipped, so callers can show out-of-range days too)."""
    if start > end:
        return {}
    schedules = schedules_for(db, batch.id)
    exceptions = exceptions_for(db, batch.id, start, end)
    out: dict[date, DayInfo] = {}
    for d in daterange(start, end):
        if d < batch.start_date or d > batch.end_date:
            out[d] = DayInfo(d, False, "Outside the batch dates", None, False)
            continue
        h = exceptions.get(d)
        if h is not None and h.kind == DayKind.EXTRA_CLASS:
            out[d] = DayInfo(d, True, None, h.name, True)
        elif h is not None:
            out[d] = DayInfo(d, False, f"Holiday: {h.name}", h.name, False)
        elif d.weekday() not in weekdays_on(schedules, d):
            out[d] = DayInfo(d, False, "Not a class weekday", None, False)
        else:
            out[d] = DayInfo(d, True, None, None, False)
    return out


def working_dates(db: Session, batch: Batch, start: date, end: date) -> set[date]:
    """Class days for a batch inside [start, end], clipped to the batch's own dates."""
    start = max(start, batch.start_date)
    end = min(end, batch.end_date)
    return {d for d, info in resolve_days(db, batch, start, end).items() if info.is_class_day}


def is_working_day(db: Session, batch: Batch, d: date) -> bool:
    return d in working_dates(db, batch, d, d)
