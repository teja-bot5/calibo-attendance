from datetime import date, datetime
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import AttendanceStatus, LeaveActionType, LeaveHalf, LeaveStatus, LeaveType, Role


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------
class LoginIn(BaseModel):
    login: str = Field(min_length=3, description="Email or username")
    password: str = Field(min_length=1)


class UserOut(ORM):
    id: int
    email: EmailStr
    username: str | None
    full_name: str
    role: Role
    mobile: str | None
    must_change_password: bool
    learner_id: int | None = None
    trainer_id: int | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=72)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=8, max_length=72)


class AdminResetRequestIn(BaseModel):
    login: str = Field(min_length=3, max_length=255, description="Email or username")
    note: str | None = Field(default=None, max_length=500)


# ---------- attendance ----------
class RosterRowOut(BaseModel):
    learner_id: int
    learner_code: str
    full_name: str
    email: str
    status: AttendanceStatus | None
    marked_at: datetime | None
    approved_leave_id: int | None
    pending_leave_id: int | None
    half_day_leave: bool
    saved_at: datetime | None = None
    saved_by_name: str | None = None


class RosterOut(BaseModel):
    batch_id: int
    batch_name: str
    date: date
    is_working_day: bool
    is_future: bool
    already_submitted: bool
    trainer_edit_deadline: date
    class_start_time: str
    late_after: str  # hint only: class start + late grace. The trainer picks Late by hand.
    rows: list[RosterRowOut]


class MarkEntry(BaseModel):
    learner_id: int
    status: AttendanceStatus


class MarkIn(BaseModel):
    batch_id: int
    date: date
    entries: list[MarkEntry] = Field(min_length=1)
    reason: str | None = Field(default=None, max_length=500)


class MarkOut(BaseModel):
    created: int
    updated: int
    unchanged: int


class SummaryOut(BaseModel):
    working_days: int
    present: int
    late: int
    absent: int
    on_leave: int
    pending_leave: int
    unmarked: int
    countable_days: int
    attended: int
    percentage: float | None


# ---------- leave ----------
class LeaveIn(BaseModel):
    leave_type: LeaveType
    half: LeaveHalf | None = None  # required for HALF_DAY, must be empty for FULL_DAY
    from_date: date
    to_date: date
    reason: str = Field(min_length=5, max_length=1000)
    document_url: str | None = Field(default=None, max_length=500, description="An http(s) link, or empty")

    @field_validator("document_url", mode="before")
    @classmethod
    def _http_link_only(cls, v):
        """Only http(s) links: a javascript:/data:/file: URL would run or open locally when a trainer clicks it."""
        if v is None or (isinstance(v, str) and not v.strip()):
            return None
        if not isinstance(v, str):
            raise ValueError("The document link must be text")
        v = v.strip()
        parts = urlsplit(v)
        if parts.scheme.lower() not in ("http", "https") or not parts.netloc or any(c.isspace() for c in v):
            raise ValueError("The document link must start with http:// or https://")
        return v


class LeavePreviewIn(BaseModel):
    leave_type: LeaveType
    from_date: date
    to_date: date


class LeaveHistoryRow(BaseModel):
    action: LeaveActionType
    actor_name: str | None
    remarks: str | None
    at: datetime


class LeaveDecisionIn(BaseModel):
    approve: bool
    remarks: str | None = Field(default=None, max_length=500)


class LeaveRevokeIn(BaseModel):
    remarks: str = Field(min_length=3, max_length=500)


class LeaveOut(ORM):
    id: int
    learner_id: int
    batch_id: int
    leave_type: LeaveType
    half: LeaveHalf | None = None
    from_date: date
    to_date: date
    reason: str
    document_url: str | None
    status: LeaveStatus
    submitted_at: datetime
    decided_at: datetime | None
    decision_remarks: str | None
    revoked_at: datetime | None = None
    revoke_reason: str | None = None
    learner_name: str | None = None
    batch_name: str | None = None
    decided_by_name: str | None = None
    class_day_count: int | None = None


class BatchMini(ORM):
    id: int
    code: str
    name: str
    course_name: str
    start_date: date
    end_date: date
    status: str
