"""Class-day rules (services/calendar.py) on an isolated in-memory database."""
from datetime import date

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.db import Base
from app.models import Batch, BatchSchedule, DayKind, Holiday
from app.services.attendance_service import late_after
from app.services.calendar import is_working_day, parse_weekdays, resolve_days, working_dates
from app.services.settings_service import validate

# December 2026: the 1st is a Tuesday.
MON, TUE, SAT, SUN = date(2026, 12, 7), date(2026, 12, 8), date(2026, 12, 12), date(2026, 12, 13)


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    event.listen(engine, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    yield s
    s.close()


@pytest.fixture
def batch(db):
    b = Batch(code="BAT-900", name="Calendar test", course_name="X",
              start_date=date(2026, 12, 1), end_date=date(2026, 12, 31))
    db.add(b)
    db.commit()
    return b


def test_no_schedule_means_mon_to_sat(db, batch):
    assert is_working_day(db, batch, SAT)
    assert not is_working_day(db, batch, SUN)


def test_schedule_applies_from_its_effective_date(db, batch):
    db.add(BatchSchedule(batch_id=batch.id, weekdays="0,1,2,3,4,5", effective_from=date(2026, 12, 1)))
    db.add(BatchSchedule(batch_id=batch.id, weekdays="0,1,2,3,4", effective_from=date(2026, 12, 10)))
    db.commit()
    assert is_working_day(db, batch, date(2026, 12, 5))        # Saturday before the change: class day
    assert not is_working_day(db, batch, SAT)                   # Saturday after the change: off
    assert is_working_day(db, batch, date(2026, 12, 11))       # Friday after the change: still on


def test_extra_class_day_turns_a_sunday_on(db, batch):
    db.add(Holiday(date=SUN, name="Make-up class", batch_id=batch.id, kind=DayKind.EXTRA_CLASS))
    db.commit()
    info = resolve_days(db, batch, SUN, SUN)[SUN]
    assert info.is_class_day and info.is_extra_class and info.holiday_name == "Make-up class"


def test_batch_entry_overrides_academy_holiday(db, batch):
    db.add(Holiday(date=MON, name="Academy off"))
    db.add(Holiday(date=TUE, name="Academy off"))
    db.add(Holiday(date=TUE, name="Exam prep", batch_id=batch.id, kind=DayKind.EXTRA_CLASS))
    db.commit()
    assert not is_working_day(db, batch, MON)
    assert is_working_day(db, batch, TUE)


def test_holiday_for_another_batch_does_not_apply(db, batch):
    other = Batch(code="BAT-901", name="Other", course_name="X", start_date=batch.start_date, end_date=batch.end_date)
    db.add(other)
    db.flush()
    db.add(Holiday(date=MON, name="Other batch off", batch_id=other.id))
    db.commit()
    assert is_working_day(db, batch, MON)
    assert not is_working_day(db, other, MON)


def test_dates_outside_the_batch_are_never_class_days(db, batch):
    assert working_dates(db, batch, date(2026, 11, 20), date(2026, 11, 30)) == set()
    assert resolve_days(db, batch, date(2026, 11, 30), date(2026, 11, 30))[date(2026, 11, 30)].reason


def test_parse_weekdays_rejects_bad_input():
    assert parse_weekdays("0,2,4") == {0, 2, 4}
    for bad in ("", "7", "0,-1"):
        with pytest.raises(ValueError):
            parse_weekdays(bad)


def test_late_after_is_class_start_plus_grace():
    assert late_after("09:30", 15) == "09:45"
    assert late_after("09:50", 15) == "10:05"


def test_settings_validation():
    validate({"late_grace_minutes": "10", "trainer_correction_window_days": "0"})
    for bad in ({"late_grace_minutes": "abc"}, {"past_leave_days_allowed": "-1"}, {"late_grace_minutes": "500"}):
        with pytest.raises(ValueError):
            validate(bad)
