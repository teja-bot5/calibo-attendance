"""Posted sessions: what happens in class and when (the learner's "Next session" card).

A session belongs to one college. batch_id set = only that batch; batch_id NULL = every batch of
that college (e.g. Saturday's MasterClass). Posting to "several batches" writes one row per batch,
so each row can later be edited or deleted on its own.

For a batch row the college shown is the batch's college (batches.college); the stored `college`
only matters for all-batch rows.
"""
import enum
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import db_enum
from app.models.people import utcnow


class SessionType(str, enum.Enum):
    CLASS = "CLASS"              # Mon/Wed/Fri 9:30-12:30
    REVISION = "REVISION"        # Saturday morning
    MASTERCLASS = "MASTERCLASS"  # Saturday afternoon
    OFFICE_DAY = "OFFICE_DAY"    # one batch a week, full day at the office


class ClassSession(Base):
    __tablename__ = "class_sessions"
    __table_args__ = (Index("ix_class_sessions_college_date", "college", "date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    college: Mapped[str] = mapped_column(String(160))
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    type: Mapped[SessionType] = mapped_column(db_enum(SessionType), default=SessionType.CLASS)
    date: Mapped[date] = mapped_column(Date, index=True)
    start_time: Mapped[str] = mapped_column(String(5))  # "09:30", IST
    end_time: Mapped[str] = mapped_column(String(5))
    title: Mapped[str] = mapped_column(String(160))
    topics: Mapped[str | None] = mapped_column(Text)    # one topic per line
    details: Mapped[str | None] = mapped_column(Text)   # announcement / what to bring
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), onupdate=utcnow)
