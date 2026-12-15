"""Admin-configurable business rules (BRD 4.4, 4.5, 5.4).

Defaults live here; the admin overrides them through the Rules screen (PATCH or PUT /api/settings).
Always read through `get_rules(db)` / `leave_approvers(db)` so code never hard-codes a policy.

leave_approvers (trainer | admin | both) is stored here too. The LEAVE_APPROVERS env var
(core/config.py) is only its default until an admin saves a value.

Not here on purpose:
  * class weekdays      -> per batch, with effective dates (batch_schedules)
"""
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import AppSetting

DEFAULTS: dict[str, str] = {
    # How many days after a date a trainer can still mark or edit that day (BRD 4.4).
    "trainer_correction_window_days": "3",
    # How many days in the past a learner may apply leave for. 0 = today onwards only (BRD 5.4).
    "past_leave_days_allowed": "0",
    # Minutes after class start before a learner counts as late. A hint for the trainer only:
    # the trainer always picks Late by hand; the server never sets it.
    "late_grace_minutes": "15",
}

# Allowed range per numeric key (inclusive). Values outside it are rejected with 422.
LIMITS: dict[str, tuple[int, int]] = {
    "trainer_correction_window_days": (0, 60),
    "past_leave_days_allowed": (0, 60),
    "late_grace_minutes": (0, 120),
}

LEAVE_APPROVERS_KEY = "leave_approvers"
APPROVER_MODES = ("trainer", "admin", "both")

# Every key an admin may write.
EDITABLE_KEYS = frozenset(DEFAULTS) | {LEAVE_APPROVERS_KEY}


@dataclass(frozen=True)
class Rules:
    trainer_correction_window_days: int
    past_leave_days_allowed: int
    late_grace_minutes: int


def _defaults() -> dict[str, str]:
    return DEFAULTS | {LEAVE_APPROVERS_KEY: get_settings().leave_approvers}


def get_raw(db: Session) -> dict[str, str]:
    """Every rule as a string, the stored value winning over the default."""
    values = _defaults()
    for row in db.query(AppSetting).all():
        if row.key in values:
            values[row.key] = row.value
    return values


def validate(values: dict[str, str]) -> dict[str, str]:
    """Raise ValueError with a readable message for any unknown key or bad value.
    Returns the values normalised for storage ("07" -> "7", " Both " -> "both")."""
    unknown = set(values) - EDITABLE_KEYS
    if unknown:
        raise ValueError(f"Unknown settings: {', '.join(sorted(unknown))}")
    clean: dict[str, str] = {}
    for key, raw in values.items():
        if key == LEAVE_APPROVERS_KEY:
            mode = str(raw).strip().lower()
            if mode not in APPROVER_MODES:
                raise ValueError("leave_approvers must be one of: trainer, admin, both")
            clean[key] = mode
            continue
        lo, hi = LIMITS[key]
        try:
            n = int(str(raw).strip())
        except ValueError:
            raise ValueError(f"{key} must be a whole number") from None
        if not lo <= n <= hi:
            raise ValueError(f"{key} must be between {lo} and {hi}")
        clean[key] = str(n)
    return clean


def save(db: Session, admin_id: int, values: dict[str, str]) -> dict[str, str]:
    """Validate and store. Raises ValueError (nothing saved) on any bad value. Returns every rule."""
    for key, value in validate(values).items():
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=value, updated_by=admin_id))
        else:
            row.value, row.updated_by = value, admin_id
    db.commit()
    return get_raw(db)


def get_rules(db: Session) -> Rules:
    v = get_raw(db)
    return Rules(
        trainer_correction_window_days=int(v["trainer_correction_window_days"]),
        past_leave_days_allowed=int(v["past_leave_days_allowed"]),
        late_grace_minutes=int(v["late_grace_minutes"]),
    )


def leave_approvers(db: Session) -> str:
    """Who may approve/reject leave: 'trainer' | 'admin' | 'both'. A stored value that is somehow
    invalid falls back to the LEAVE_APPROVERS default rather than locking every leave."""
    row = db.get(AppSetting, LEAVE_APPROVERS_KEY)
    if row is not None and row.value in APPROVER_MODES:
        return row.value
    return get_settings().leave_approvers
