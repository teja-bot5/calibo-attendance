"""Admin-configurable business rules (BRD 4.4, 4.5, 5.4).

Defaults live here; the admin overrides them through the Rules screen (PUT /api/settings).
Always read through `get_rules(db)` so code never hard-codes a policy.

Not here on purpose:
  * who approves leave  -> server config LEAVE_APPROVERS (core/config.py), no on-screen toggle
  * class weekdays      -> per batch, with effective dates (batch_schedules)
"""
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.models import AppSetting

DEFAULTS: dict[str, str] = {
    # How many days after a date a trainer can still mark or edit that day (BRD 4.4).
    "trainer_correction_window_days": "3",
    # How many days in the past a learner may apply leave for. 0 = today onwards only (BRD 5.4).
    "past_leave_days_allowed": "2",
    # Minutes after class start before a learner counts as late. A hint for the trainer only:
    # the trainer always picks Late by hand; the server never sets it.
    "late_grace_minutes": "15",
}

# Allowed range per key (inclusive). Values outside it are rejected with 422.
LIMITS: dict[str, tuple[int, int]] = {
    "trainer_correction_window_days": (0, 60),
    "past_leave_days_allowed": (0, 60),
    "late_grace_minutes": (0, 120),
}


@dataclass(frozen=True)
class Rules:
    trainer_correction_window_days: int
    past_leave_days_allowed: int
    late_grace_minutes: int


def get_raw(db: Session) -> dict[str, str]:
    values = dict(DEFAULTS)
    for row in db.query(AppSetting).all():
        if row.key in values:
            values[row.key] = row.value
    return values


def validate(values: dict[str, str]) -> None:
    """Raise ValueError with a readable message if any value is not a whole number in range."""
    for key, raw in values.items():
        lo, hi = LIMITS[key]
        try:
            n = int(str(raw).strip())
        except ValueError:
            raise ValueError(f"{key} must be a whole number") from None
        if not lo <= n <= hi:
            raise ValueError(f"{key} must be between {lo} and {hi}")


def get_rules(db: Session) -> Rules:
    v = get_raw(db)
    return Rules(
        trainer_correction_window_days=int(v["trainer_correction_window_days"]),
        past_leave_days_allowed=int(v["past_leave_days_allowed"]),
        late_grace_minutes=int(v["late_grace_minutes"]),
    )
