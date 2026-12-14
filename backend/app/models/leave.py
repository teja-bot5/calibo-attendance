from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.enums import LeaveActionType, LeaveHalf, LeaveStatus, LeaveType, db_enum
from app.models.people import Learner, User, utcnow


class LeaveApplication(Base):
    __tablename__ = "leave_applications"
    __table_args__ = (CheckConstraint("from_date <= to_date", name="ck_leave_date_order"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("learners.id", ondelete="CASCADE"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    leave_type: Mapped[LeaveType] = mapped_column(db_enum(LeaveType))
    half: Mapped[LeaveHalf | None] = mapped_column(db_enum(LeaveHalf), nullable=True)  # HALF_DAY only
    from_date: Mapped[date] = mapped_column(Date)
    to_date: Mapped[date] = mapped_column(Date)
    reason: Mapped[str] = mapped_column(Text)
    document_url: Mapped[str | None] = mapped_column(String(500))
    status: Mapped[LeaveStatus] = mapped_column(db_enum(LeaveStatus), default=LeaveStatus.PENDING, index=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decision_remarks: Mapped[str | None] = mapped_column(String(500))
    revoked_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoke_reason: Mapped[str | None] = mapped_column(String(500))

    learner: Mapped[Learner] = relationship()
    decider: Mapped[User | None] = relationship(foreign_keys=[decided_by])
    actions: Mapped[list["LeaveAction"]] = relationship(back_populates="leave", order_by="LeaveAction.created_at")


class LeaveAction(Base):
    """History of every step a leave went through (table `leave_approvals` in the BRD)."""

    __tablename__ = "leave_approvals"

    id: Mapped[int] = mapped_column(primary_key=True)
    leave_id: Mapped[int] = mapped_column(ForeignKey("leave_applications.id", ondelete="CASCADE"), index=True)
    action: Mapped[LeaveActionType] = mapped_column(db_enum(LeaveActionType))
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    remarks: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    leave: Mapped[LeaveApplication] = relationship(back_populates="actions")
    actor: Mapped[User | None] = relationship()
