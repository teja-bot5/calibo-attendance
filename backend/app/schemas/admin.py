"""Request/response shapes for admin management: batches, schedules, holidays, trainers, learners."""
import re
from datetime import date

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models import BatchStatus, DayKind
from app.models.batches import DEFAULT_COLLEGE
from app.schemas.common import ORM

TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"
_TIME_IN = re.compile(r"^([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d(\.\d+)?)?$")
MOBILE_PATTERN = r"^\+?\d{10,15}$"


def hhmm(v: str | None) -> str | None:
    """Class start time as "HH:MM". Also takes "9:30" and "09:30:00" (what a browser time input may send)."""
    if v is None:
        return None
    m = _TIME_IN.match(str(v).strip())
    if not m:
        raise ValueError("Time must look like 09:30 (24-hour HH:MM)")
    return f"{int(m.group(1)):02d}:{m.group(2)}"


def _weekdays(v: list[int]) -> list[int]:
    if not v or any(d < 0 or d > 6 for d in v):
        raise ValueError("Weekdays must be numbers 0 (Mon) to 6 (Sun), at least one")
    return sorted(set(v))


# ---------- batches ----------
class BatchCreate(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    course_name: str = Field(min_length=2, max_length=120)
    college: str = Field(default=DEFAULT_COLLEGE, min_length=2, max_length=160)
    start_date: date
    end_date: date
    class_start_time: str = Field(default="09:30", description='"HH:MM", 24-hour, IST', examples=["09:30"])
    weekdays: list[int] = Field(default=[0, 1, 2, 3, 4, 5], description="Mon=0 ... Sun=6")
    trainer_ids: list[int] = Field(default_factory=list, description="First one is the primary trainer")

    _wd = field_validator("weekdays")(_weekdays)
    _t = field_validator("class_start_time")(hhmm)


class BatchUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=120)
    course_name: str | None = Field(default=None, min_length=2, max_length=120)
    college: str | None = Field(default=None, min_length=2, max_length=160)
    start_date: date | None = None
    end_date: date | None = None
    class_start_time: str | None = Field(default=None, description='"HH:MM", 24-hour, IST', examples=["09:30"])

    _t = field_validator("class_start_time")(hhmm)


class BatchStatusIn(BaseModel):
    status: BatchStatus


class TrainerAssignIn(BaseModel):
    trainer_id: int
    is_primary: bool = False


class ScheduleIn(BaseModel):
    weekdays: list[int] = Field(description="Mon=0 ... Sun=6")
    effective_from: date
    confirm: bool = Field(default=False, description="Proceed even if existing marks stop counting")

    _wd = field_validator("weekdays")(_weekdays)


class ScheduleOut(BaseModel):
    id: int
    batch_id: int
    weekdays: list[int]
    effective_from: date


class TrainerMini(BaseModel):
    trainer_id: int
    user_id: int
    trainer_code: str
    full_name: str
    is_primary: bool


class BatchOut(BaseModel):
    id: int
    code: str
    name: str
    course_name: str
    college: str
    start_date: date
    end_date: date
    class_start_time: str
    status: BatchStatus
    learner_count: int
    trainers: list[TrainerMini]
    weekdays_today: list[int]


class BatchLearner(BaseModel):
    learner_id: int
    learner_code: str
    full_name: str
    email: str
    is_active: bool
    start_date: date


class BatchDetail(BatchOut):
    learners: list[BatchLearner]
    schedules: list[ScheduleOut]


# ---------- holidays / extra class days ----------
class HolidayIn(BaseModel):
    date: date
    name: str = Field(min_length=2, max_length=120)
    batch_id: int | None = Field(default=None, description="Empty = academy-wide")
    kind: DayKind = DayKind.OFF
    confirm: bool = Field(default=False, description="Proceed even if existing marks stop counting")


class HolidayOut(ORM):
    id: int
    date: date
    name: str
    batch_id: int | None
    kind: DayKind
    batch_name: str | None = None


# ---------- people ----------
class PersonCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    mobile: str | None = Field(default=None, pattern=MOBILE_PATTERN)
    username: str | None = Field(default=None, min_length=3, max_length=60, pattern=r"^[a-zA-Z0-9._-]+$")


class PersonUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    mobile: str | None = Field(default=None, pattern=MOBILE_PATTERN,
                               description='Send null (or "") to remove the number')
    username: str | None = Field(default=None, min_length=3, max_length=60, pattern=r"^[a-zA-Z0-9._-]+$")

    @field_validator("mobile", mode="before")
    @classmethod
    def _blank_mobile_is_none(cls, v):
        return None if isinstance(v, str) and not v.strip() else v


class LearnerUpdate(PersonUpdate):
    joining_date: date | None = Field(default=None, description="YYYY-MM-DD. Also moves the start of the "
                                      "learner's current batch. Not in the future, not after the batch ends.")


class LearnerCreate(PersonCreate):
    batch_id: int | None = None
    start_date: date | None = Field(default=None, description="First day in the batch. Default: today or batch start")


class TrainerOut(BaseModel):
    trainer_id: int
    user_id: int
    trainer_code: str
    full_name: str
    email: str
    mobile: str | None
    is_active: bool
    batches: list[dict]


class LearnerOut(BaseModel):
    learner_id: int
    user_id: int
    learner_code: str
    full_name: str
    email: str
    mobile: str | None
    is_active: bool
    joining_date: date
    batch_id: int | None
    batch_name: str | None


class BatchHistoryRow(BaseModel):
    batch_id: int
    batch_name: str
    start_date: date
    end_date: date | None


class LearnerDetail(LearnerOut):
    history: list[BatchHistoryRow]


class CreatedWithPassword(BaseModel):
    """temp_password is shown ONCE. It is never stored in plain text or logged."""
    temp_password: str


class TrainerCreated(CreatedWithPassword):
    trainer: TrainerOut


class LearnerCreated(CreatedWithPassword):
    learner: LearnerOut


class AssignIn(BaseModel):
    batch_id: int
    start_date: date


class TransferIn(BaseModel):
    to_batch_id: int
    effective_date: date = Field(description="First day in the new batch")


class BulkIdsIn(BaseModel):
    learner_ids: list[int] = Field(min_length=1, max_length=500)


class ImportRowError(BaseModel):
    row: int  # 1-based line number in the file, header = row 1
    email: str | None
    reasons: list[str]


class ImportCreated(BaseModel):
    row: int
    learner_code: str
    full_name: str
    email: str
    batch_name: str | None
    temp_password: str


class ImportResult(BaseModel):
    created: list[ImportCreated]
    rejected: list[ImportRowError]


class ActiveOut(BaseModel):
    user_id: int
    is_active: bool
