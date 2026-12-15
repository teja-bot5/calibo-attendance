"""All database tables. Import from here: `from app.models import User, Batch, ...`.

Table map (matches BRD section 9):
    users                  login + role            -> User
    learners / trainers    profiles                -> Learner, Trainer
    batches                                        -> Batch
    learner_batches        assignment + history    -> LearnerBatch
    trainer_batches                                -> TrainerBatch
    attendance             one row per learner/batch/day -> Attendance
    attendance_audit_logs  every change            -> AttendanceAudit
    leave_applications                             -> LeaveApplication
    leave_approvals        decision history        -> LeaveAction
    batch_schedules        per-batch class weekdays with effective dates -> BatchSchedule
    holidays               OFF days + EXTRA_CLASS days -> Holiday
    notifications                                  -> Notification
    app_settings           admin-configurable rules -> AppSetting
    password_reset_tokens  email reset links (hashed) -> PasswordResetToken
    admin_requests         password-reset / old-day-correction requests -> AdminRequest
    class_sessions         posted classes / revision / masterclass / office day -> ClassSession
"""
from app.models.enums import (
    AttendanceStatus,
    AuditSource,
    BatchStatus,
    DayKind,
    LeaveActionType,
    LeaveStatus,
    LeaveHalf,
    LeaveType,
    RequestStatus,
    RequestType,
    Role,
)
from app.models.people import Learner, Trainer, User
from app.models.batches import Batch, BatchSchedule, LearnerBatch, TrainerBatch
from app.models.attendance import Attendance, AttendanceAudit
from app.models.leave import LeaveAction, LeaveApplication
from app.models.misc import AppSetting, Holiday, Notification
from app.models.requests import AdminRequest, PasswordResetToken
from app.models.sessions import ClassSession, SessionType

__all__ = [
    "AttendanceStatus", "AuditSource", "BatchStatus", "DayKind", "LeaveActionType", "LeaveHalf", "LeaveStatus", "LeaveType",
    "RequestStatus", "RequestType", "Role",
    "User", "Learner", "Trainer", "Batch", "BatchSchedule", "LearnerBatch", "TrainerBatch",
    "Attendance", "AttendanceAudit", "LeaveApplication", "LeaveAction",
    "Holiday", "Notification", "AppSetting", "PasswordResetToken", "AdminRequest", "ClassSession", "SessionType",
]
