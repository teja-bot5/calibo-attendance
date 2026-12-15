import enum

from sqlalchemy import Enum as SAEnum


class Role(str, enum.Enum):
    ADMIN = "ADMIN"
    TRAINER = "TRAINER"
    LEARNER = "LEARNER"


class BatchStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    INACTIVE = "INACTIVE"


class AttendanceStatus(str, enum.Enum):
    PRESENT = "PRESENT"
    ABSENT = "ABSENT"
    LATE = "LATE"
    ON_LEAVE = "ON_LEAVE"  # only ever set by an approved leave, never picked by hand


class LeaveType(str, enum.Enum):
    FULL_DAY = "FULL_DAY"
    HALF_DAY = "HALF_DAY"


class LeaveHalf(str, enum.Enum):
    """Which half of the day a HALF_DAY leave covers. NULL for a full-day leave."""
    FIRST_HALF = "FIRST_HALF"
    SECOND_HALF = "SECOND_HALF"


class LeaveStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"  # withdrawn by the learner while pending
    REVOKED = "REVOKED"      # approved, then undone by an admin


class LeaveActionType(str, enum.Enum):
    SUBMITTED = "SUBMITTED"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    REVOKED = "REVOKED"


class AuditSource(str, enum.Enum):
    TRAINER_EDIT = "TRAINER_EDIT"      # trainer changed a mark inside the correction window
    ADMIN_CORRECTION = "ADMIN_CORRECTION"
    LEAVE_SYNC = "LEAVE_SYNC"          # system changed it because a leave was approved/cancelled
    JOINING_DATE = "JOINING_DATE"      # admin moved a learner's joining date (no status change; see reason)


class DayKind(str, enum.Enum):
    OFF = "OFF"                  # holiday: no class that day
    EXTRA_CLASS = "EXTRA_CLASS"  # class on a day that is normally off (e.g. a Sunday make-up class)


class RequestType(str, enum.Enum):
    PASSWORD_RESET = "PASSWORD_RESET"  # user can't use email reset; admin issues a temporary password
    OLD_DAY_MARK = "OLD_DAY_MARK"      # trainer asks admin to correct a day outside the edit window


class RequestStatus(str, enum.Enum):
    PENDING = "PENDING"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


def db_enum(enum_cls):
    """Store enums as VARCHAR + CHECK so the same schema works on SQLite and Postgres."""
    return SAEnum(enum_cls, native_enum=False, length=20, validate_strings=True)
