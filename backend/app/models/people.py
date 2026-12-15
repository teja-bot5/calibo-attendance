from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.enums import Role, db_enum


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """One login account per person. Role decides what they can see (BRD rule: unique login per user)."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    username: Mapped[str | None] = mapped_column(String(60), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(db_enum(Role), index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    mobile: Mapped[str | None] = mapped_column(String(20))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Set on every password change/reset. Access tokens issued before it are refused (core/deps.py).
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    learner: Mapped["Learner | None"] = relationship(back_populates="user", uselist=False)
    trainer: Mapped["Trainer | None"] = relationship(back_populates="user", uselist=False)

    @property
    def learner_id(self) -> int | None:
        return self.learner.id if self.learner else None

    @property
    def trainer_id(self) -> int | None:
        return self.trainer.id if self.trainer else None


class Learner(Base):
    __tablename__ = "learners"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    learner_code: Mapped[str] = mapped_column(String(20), unique=True)  # e.g. LRN-0001, shown in UI
    joining_date: Mapped[date] = mapped_column(Date)

    user: Mapped[User] = relationship(back_populates="learner")
    batch_links: Mapped[list["LearnerBatch"]] = relationship(  # noqa: F821
        back_populates="learner", order_by="LearnerBatch.start_date"
    )


class Trainer(Base):
    __tablename__ = "trainers"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    trainer_code: Mapped[str] = mapped_column(String(20), unique=True)  # e.g. TRN-001

    user: Mapped[User] = relationship(back_populates="trainer")
    batch_links: Mapped[list["TrainerBatch"]] = relationship(back_populates="trainer")  # noqa: F821
