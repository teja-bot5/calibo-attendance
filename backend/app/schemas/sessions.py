"""Request/response shapes for posted sessions (class, revision, masterclass, office day)."""
from datetime import date as Day, datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models import SessionType
from app.schemas.admin import TIME_PATTERN


def _clean_topics(v: list[str]) -> list[str]:
    out = [t.strip() for t in v if t and t.strip()]
    if len(out) > 20:
        raise ValueError("At most 20 topics")
    if any(len(t) > 160 for t in out):
        raise ValueError("Each topic must be 160 characters or fewer")
    return out


class _Times(BaseModel):
    @model_validator(mode="after")
    def _order(self):
        start, end = getattr(self, "start_time", None), getattr(self, "end_time", None)
        if start and end and start >= end:
            raise ValueError("The end time must be after the start time")
        return self


class SessionCreate(_Times):
    all_batches: bool = Field(default=False, description="Admin only: one post for every batch of `college`")
    college: str | None = Field(default=None, min_length=2, max_length=160,
                                description="Needed with all_batches; otherwise taken from each batch")
    batch_ids: list[int] = Field(default_factory=list, description="One row is created per batch")
    type: SessionType = SessionType.CLASS
    date: Day
    start_time: str = Field(pattern=TIME_PATTERN)
    end_time: str = Field(pattern=TIME_PATTERN)
    title: str = Field(min_length=2, max_length=160)
    topics: list[str] = Field(default_factory=list)
    details: str | None = Field(default=None, max_length=4000)

    _t = field_validator("topics")(_clean_topics)

    @model_validator(mode="after")
    def _target(self):
        if self.all_batches and self.batch_ids:
            raise ValueError("Pick batches or 'all batches', not both")
        if not self.all_batches and not self.batch_ids:
            raise ValueError("Pick at least one batch")
        return self


class SessionUpdate(_Times):
    type: SessionType | None = None
    date: Day | None = None
    start_time: str | None = Field(default=None, pattern=TIME_PATTERN)
    end_time: str | None = Field(default=None, pattern=TIME_PATTERN)
    title: str | None = Field(default=None, min_length=2, max_length=160)
    topics: list[str] | None = None
    details: str | None = Field(default=None, max_length=4000)

    @field_validator("topics")
    @classmethod
    def _t(cls, v):
        return None if v is None else _clean_topics(v)


class SessionOut(BaseModel):
    id: int
    college: str
    batch_id: int | None  # None = every batch of the college
    batch_code: str | None
    batch_name: str | None
    type: SessionType
    date: Day
    start_time: str
    end_time: str
    title: str
    topics: list[str]
    details: str | None
    created_by_name: str | None
    created_at: datetime
    can_edit: bool  # for the signed-in user
