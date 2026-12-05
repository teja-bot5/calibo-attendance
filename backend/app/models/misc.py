from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import DayKind, db_enum
from app.models.people import utcnow


class Holiday(Base):
    """A calendar exception. batch_id NULL = academy-wide; otherwise only that batch.

    kind OFF = no class that day. kind EXTRA_CLASS = class on a day that is normally off.
    A batch-specific entry overrides an academy-wide one on the same date.
    """

    __tablename__ = "holidays"
    __table_args__ = (
        Index("uq_holiday_academy", "date", unique=True,
              sqlite_where=text("batch_id IS NULL"), postgresql_where=text("batch_id IS NULL")),
        Index("uq_holiday_batch", "date", "batch_id", unique=True,
              sqlite_where=text("batch_id IS NOT NULL"), postgresql_where=text("batch_id IS NOT NULL")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    name: Mapped[str] = mapped_column(String(120))
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"))
    kind: Mapped[DayKind] = mapped_column(db_enum(DayKind), default=DayKind.OFF, server_default="OFF")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40), default="GENERAL", server_default="GENERAL")
    # Same key twice = same notification; the second insert is skipped (e.g. the 11:00 unmarked check).
    dedupe_key: Mapped[str | None] = mapped_column(String(160), unique=True)
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str | None] = mapped_column(String(255))  # frontend route, e.g. /learner/leaves/12
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AppSetting(Base):
    """Admin-configurable business rules, stored as key/value. See services/settings_service.py."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(String(255))
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
