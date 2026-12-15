from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.enums import BatchStatus, db_enum
from app.models.people import Learner, Trainer, utcnow

DEFAULT_COLLEGE = "Dhanekula Institute of Engineering and Technology"


class Batch(Base):
    __tablename__ = "batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)  # auto: BAT-001
    name: Mapped[str] = mapped_column(String(120), unique=True)  # "DIET Path-2 Batch-1"
    course_name: Mapped[str] = mapped_column(String(120))
    # Every batch of a college follows the same course; sessions can be posted to all of them at once.
    college: Mapped[str] = mapped_column(String(160), default=DEFAULT_COLLEGE, server_default=DEFAULT_COLLEGE,
                                         index=True)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    # Shown to trainers as a hint ("late after 09:45" with the late grace). The trainer always picks Late.
    class_start_time: Mapped[str] = mapped_column(String(5), default="09:30", server_default="09:30")
    status: Mapped[BatchStatus] = mapped_column(db_enum(BatchStatus), default=BatchStatus.ACTIVE)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    learner_links: Mapped[list["LearnerBatch"]] = relationship(back_populates="batch")
    trainer_links: Mapped[list["TrainerBatch"]] = relationship(back_populates="batch")


class LearnerBatch(Base):
    """Learner-to-batch assignment WITH history.

    A transfer never deletes a row: the old row gets an end_date, a new row starts.
    end_date IS NULL means "currently in this batch". The partial unique index below
    enforces the BRD rule "a learner can belong to one active batch at a time".
    Attendance/leave rows keep their own batch_id, so old records stay with the old batch.
    """

    __tablename__ = "learner_batches"
    __table_args__ = (
        Index(
            "uq_learner_one_active_batch",
            "learner_id",
            unique=True,
            sqlite_where=text("end_date IS NULL"),
            postgresql_where=text("end_date IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("learners.id", ondelete="CASCADE"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)  # last day in this batch (inclusive)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    learner: Mapped[Learner] = relationship(back_populates="batch_links")
    batch: Mapped[Batch] = relationship(back_populates="learner_links")

    def covers(self, d: date) -> bool:
        return self.start_date <= d and (self.end_date is None or d <= self.end_date)


class TrainerBatch(Base):
    __tablename__ = "trainer_batches"
    __table_args__ = (UniqueConstraint("trainer_id", "batch_id", name="uq_trainer_batch"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=True)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    trainer: Mapped[Trainer] = relationship(back_populates="batch_links")
    batch: Mapped[Batch] = relationship(back_populates="trainer_links")


class BatchSchedule(Base):
    """A batch's class weekdays, valid from `effective_from` until the next schedule row starts.

    weekdays: comma-separated Python weekday numbers, Mon=0 ... Sun=6 (e.g. "0,1,2,3,4,5").
    A batch with no rows uses Mon-Sat. See services/calendar.py.
    """

    __tablename__ = "batch_schedules"
    __table_args__ = (UniqueConstraint("batch_id", "effective_from", name="uq_schedule_batch_from"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    weekdays: Mapped[str] = mapped_column(String(20))
    effective_from: Mapped[date] = mapped_column(Date)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    @property
    def weekday_set(self) -> frozenset[int]:
        return frozenset(int(x) for x in self.weekdays.split(",") if x.strip())
