from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.enums import AttendanceStatus, AuditSource, db_enum
from app.models.people import Learner, User, utcnow


class Attendance(Base):
    """BRD rule: exactly one record per learner per batch per day (DB-enforced)."""

    __tablename__ = "attendance"
    __table_args__ = (
        UniqueConstraint("learner_id", "batch_id", "date", name="uq_attendance_learner_batch_date"),
        Index("ix_attendance_batch_date", "batch_id", "date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("learners.id", ondelete="CASCADE"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"))
    date: Mapped[date] = mapped_column(Date)
    status: Mapped[AttendanceStatus] = mapped_column(db_enum(AttendanceStatus))
    # Set when status came from an approved leave; lets us undo it cleanly if the leave is cancelled.
    leave_id: Mapped[int | None] = mapped_column(ForeignKey("leave_applications.id", ondelete="SET NULL"))
    marked_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    marked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    learner: Mapped[Learner] = relationship()


class AttendanceAudit(Base):
    """Every change to an existing attendance row lands here (BRD: auditability).

    learner/batch/date are copied in so the log survives even if the attendance row is removed
    (e.g. a revoked leave clears its On Leave rows). new_status NULL = the mark was cleared.
    """

    __tablename__ = "attendance_audit_logs"
    __table_args__ = (Index("ix_audit_learner_date", "learner_id", "date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    attendance_id: Mapped[int | None] = mapped_column(ForeignKey("attendance.id", ondelete="SET NULL"))
    learner_id: Mapped[int] = mapped_column(ForeignKey("learners.id", ondelete="CASCADE"))
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"))
    date: Mapped[date] = mapped_column(Date)
    old_status: Mapped[AttendanceStatus | None] = mapped_column(db_enum(AttendanceStatus))
    new_status: Mapped[AttendanceStatus | None] = mapped_column(db_enum(AttendanceStatus))
    source: Mapped[AuditSource] = mapped_column(db_enum(AuditSource))
    reason: Mapped[str | None] = mapped_column(String(500))
    changed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    changer: Mapped[User | None] = relationship()
