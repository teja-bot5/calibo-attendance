"""Admin-configurable business rules (BRD 4.4, 4.5, 5.4).

Defaults live here; the admin overrides them through the Settings screen (PUT /api/settings).
Always read through `get_rules(db)` so code never hard-codes a policy.
"""
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.models import AppSetting

DEFAULTS: dict[str, str] = {
    # Can trainers give the final approve/reject on leave, or only admins? (BRD 4.5)
    "trainer_can_approve_leave": "true",
    # How many days after a date a trainer can still edit that day's marks (BRD 4.4).
    "trainer_correction_window_days": "3",
    # How many days in the past a learner may apply leave for. 0 = today onwards only (BRD 5.4).
    "past_leave_days_allowed": "2",
    # Working weekdays, Python numbering: Mon=0 ... Sun=6. Mon-Sat by default.
    "working_weekdays": "0,1,2,3,4,5",
}


@dataclass(frozen=True)
class Rules:
    trainer_can_approve_leave: bool
    trainer_correction_window_days: int
    past_leave_days_allowed: int
    working_weekdays: frozenset[int]


def get_raw(db: Session) -> dict[str, str]:
    values = dict(DEFAULTS)
    for row in db.query(AppSetting).all():
        if row.key in values:
            values[row.key] = row.value
    return values


def get_rules(db: Session) -> Rules:
    v = get_raw(db)
    return Rules(
        trainer_can_approve_leave=v["trainer_can_approve_leave"].lower() == "true",
        trainer_correction_window_days=int(v["trainer_correction_window_days"]),
        past_leave_days_allowed=int(v["past_leave_days_allowed"]),
        working_weekdays=frozenset(int(x) for x in v["working_weekdays"].split(",") if x.strip()),
    )
