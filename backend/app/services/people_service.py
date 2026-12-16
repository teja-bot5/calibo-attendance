"""Trainers and learners: accounts, batch assignment, transfers and CSV import (BRD 3.4).

Temporary passwords are returned ONCE to the admin who created the account. They are hashed
before storage and never logged. Every new account must change its password on first login.
"""
import csv
import io
import re
import secrets
from datetime import date, timedelta

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.security import hash_password
from app.models import (
    Attendance,
    AttendanceAudit,
    AuditSource,
    Batch,
    BatchStatus,
    Learner,
    LearnerBatch,
    LeaveApplication,
    LeaveStatus,
    Role,
    Trainer,
    TrainerBatch,
    User,
)
from app.services.batch_service import get_batch, next_code
from app.services.calendar import academy_today
from app.services.errors import Conflict, Invalid, NotFound

MOBILE_RE = re.compile(r"^\+?\d{10,15}$")
MAX_IMPORT_ROWS = 1000


def temp_password() -> str:
    return "Calibo-" + secrets.token_urlsafe(6)


def _email_taken(db: Session, email: str, exclude_user_id: int | None = None) -> bool:
    stmt = select(User.id).where(func.lower(User.email) == email.strip().lower())
    if exclude_user_id:
        stmt = stmt.where(User.id != exclude_user_id)
    return db.scalar(stmt) is not None


def _username_taken(db: Session, username: str, exclude_user_id: int | None = None) -> bool:
    stmt = select(User.id).where(func.lower(User.username) == username.strip().lower())
    if exclude_user_id:
        stmt = stmt.where(User.id != exclude_user_id)
    return db.scalar(stmt) is not None


def _new_user(db: Session, data, role: Role, password: str) -> User:
    email = str(data.email).strip().lower()
    if _email_taken(db, email):
        raise Conflict(f"{email} is already registered")
    if data.username and _username_taken(db, data.username):
        raise Conflict(f"Username {data.username} is taken")
    u = User(email=email, username=data.username, full_name=data.full_name.strip(), mobile=data.mobile,
             role=role, password_hash=hash_password(password, temporary=True), must_change_password=True)
    db.add(u)
    db.flush()
    return u


# Fields an explicit null clears. For the others a null means "leave as it is".
CLEARABLE = frozenset({"mobile"})


def update_user(db: Session, user: User, data, *, exclude: frozenset[str] = frozenset()) -> User:
    changes = {k: v for k, v in data.model_dump(exclude_unset=True, exclude=set(exclude)).items()
               if v is not None or k in CLEARABLE}
    if "email" in changes:
        changes["email"] = str(changes["email"]).strip().lower()
        if _email_taken(db, changes["email"], user.id):
            raise Conflict(f"{changes['email']} is already registered")
    if "username" in changes and _username_taken(db, changes["username"], user.id):
        raise Conflict(f"Username {changes['username']} is taken")
    for key, value in changes.items():
        setattr(user, key, value.strip() if isinstance(value, str) else value)
    db.commit()
    return user


def set_active(db: Session, user: User, active: bool) -> User:
    user.is_active = active
    db.commit()
    return user


# ---------- trainers ----------

def get_trainer(db: Session, trainer_id: int) -> Trainer:
    t = db.get(Trainer, trainer_id)
    if t is None:
        raise NotFound("Trainer not found")
    return t


def trainer_out(db: Session, t: Trainer) -> dict:
    batches = db.execute(
        select(Batch.id, Batch.name, TrainerBatch.is_primary)
        .join(TrainerBatch, TrainerBatch.batch_id == Batch.id)
        .where(TrainerBatch.trainer_id == t.id)
        .order_by(Batch.name)
    ).all()
    u = t.user
    return {"trainer_id": t.id, "user_id": u.id, "trainer_code": t.trainer_code, "full_name": u.full_name,
            "email": u.email, "mobile": u.mobile, "is_active": u.is_active,
            "batches": [{"batch_id": b, "name": n, "is_primary": p} for b, n, p in batches]}


def list_trainers(db: Session, q: str | None, active: bool | None) -> list[Trainer]:
    stmt = select(Trainer).join(User, User.id == Trainer.user_id).options(joinedload(Trainer.user))
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(User.full_name).like(like), func.lower(User.email).like(like),
                              func.lower(Trainer.trainer_code).like(like)))
    if active is not None:
        stmt = stmt.where(User.is_active.is_(active))
    return list(db.scalars(stmt.order_by(User.full_name)).unique())


def create_trainer(db: Session, data) -> tuple[Trainer, str]:
    password = temp_password()
    u = _new_user(db, data, Role.TRAINER, password)
    t = Trainer(user_id=u.id, trainer_code=next_code(db, Trainer.trainer_code, "TRN", 3))
    db.add(t)
    db.commit()
    return t, password


# ---------- learners ----------

def get_learner(db: Session, learner_id: int) -> Learner:
    lr = db.get(Learner, learner_id)
    if lr is None:
        raise NotFound("Learner not found")
    return lr


def current_link(db: Session, learner_id: int) -> LearnerBatch | None:
    return db.scalar(select(LearnerBatch).where(LearnerBatch.learner_id == learner_id,
                                                LearnerBatch.end_date.is_(None)))


def learner_out(db: Session, lr: Learner) -> dict:
    link = current_link(db, lr.id)
    batch = db.get(Batch, link.batch_id) if link else None
    u = lr.user
    return {"learner_id": lr.id, "user_id": u.id, "learner_code": lr.learner_code, "full_name": u.full_name,
            "email": u.email, "mobile": u.mobile, "is_active": u.is_active, "joining_date": lr.joining_date,
            "batch_id": batch.id if batch else None, "batch_name": batch.name if batch else None}


def learner_detail(db: Session, lr: Learner) -> dict:
    history = db.execute(
        select(LearnerBatch, Batch.name).join(Batch, Batch.id == LearnerBatch.batch_id)
        .where(LearnerBatch.learner_id == lr.id).order_by(LearnerBatch.start_date)
    ).all()
    return learner_out(db, lr) | {"history": [
        {"batch_id": lb.batch_id, "batch_name": name, "start_date": lb.start_date, "end_date": lb.end_date}
        for lb, name in history
    ]}


def list_learners(db: Session, *, batch_id: int | None, active: bool | None, q: str | None,
                  only_batch_ids: set[int] | None, college: str | None = None) -> list[Learner]:
    """only_batch_ids (trainer scope): learners who are or were in one of these batches.
    college: learners whose current batch belongs to that college (case-insensitive)."""
    stmt = select(Learner).join(User, User.id == Learner.user_id).options(joinedload(Learner.user))
    if batch_id is not None:
        stmt = stmt.where(Learner.id.in_(select(LearnerBatch.learner_id).where(
            LearnerBatch.batch_id == batch_id, LearnerBatch.end_date.is_(None))))
    if only_batch_ids is not None:
        stmt = stmt.where(Learner.id.in_(select(LearnerBatch.learner_id).where(
            LearnerBatch.batch_id.in_(only_batch_ids))))
    if college and college.strip():
        stmt = stmt.where(Learner.id.in_(
            select(LearnerBatch.learner_id).join(Batch, Batch.id == LearnerBatch.batch_id)
            .where(LearnerBatch.end_date.is_(None), func.lower(Batch.college) == college.strip().lower())))
    if active is not None:
        stmt = stmt.where(User.is_active.is_(active))
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(User.full_name).like(like), func.lower(User.email).like(like),
                              func.lower(Learner.learner_code).like(like)))
    return list(db.scalars(stmt.order_by(User.full_name)).unique())


def _default_start(batch: Batch) -> date:
    return max(academy_today(), batch.start_date)


def set_joining_date(db: Session, admin: User, lr: Learner, new: date) -> None:
    """Move a learner's joining date and the start of their current batch link with it.
    Refused (422) if it is in the future, outside the batch dates, overlaps their previous batch, or
    would leave attendance marks / live leave before the new start. One audit row records the change.
    Caller commits (so a failing profile edit in the same request saves nothing)."""
    if new > academy_today():
        raise Invalid("The joining date can't be in the future")
    link = current_link(db, lr.id)
    if link is None:
        raise Invalid("This learner isn't in a batch. Assign them to a batch with a start date instead.")
    batch = get_batch(db, link.batch_id)
    if new > batch.end_date:
        raise Invalid(f"The joining date can't be after the batch ends ({batch.end_date:%d %b %Y})")
    if new < batch.start_date:
        raise Invalid(f"The joining date can't be before the batch starts ({batch.start_date:%d %b %Y})")
    if new == lr.joining_date and new == link.start_date:
        return
    last = db.scalar(select(func.max(LearnerBatch.end_date)).where(
        LearnerBatch.learner_id == lr.id, LearnerBatch.id != link.id))
    if last and new <= last:
        raise Invalid(f"The joining date must be after their previous batch ended ({last:%d %b %Y})")
    if new > link.start_date:
        marks = db.scalar(select(func.count(Attendance.id)).where(
            Attendance.learner_id == lr.id, Attendance.batch_id == link.batch_id, Attendance.date < new))
        if marks:
            raise Invalid(f"They have {marks} attendance mark(s) before {new:%d %b %Y}. "
                          "Pick an earlier joining date.", details={"marks": marks})
        leaves = db.scalar(select(func.count(LeaveApplication.id)).where(
            LeaveApplication.learner_id == lr.id, LeaveApplication.batch_id == link.batch_id,
            LeaveApplication.status.in_([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
            LeaveApplication.from_date < new))
        if leaves:
            raise Invalid(f"They have {leaves} pending or approved leave(s) before {new:%d %b %Y}. "
                          "Pick an earlier joining date.", details={"leaves": leaves})
    db.add(AttendanceAudit(
        learner_id=lr.id, batch_id=link.batch_id, date=new, old_status=None, new_status=None,
        source=AuditSource.JOINING_DATE, changed_by=admin.id,
        reason=f"Joining date changed from {lr.joining_date:%d %b %Y} to {new:%d %b %Y} "
               f"(start in {batch.name} was {link.start_date:%d %b %Y})",
    ))
    lr.joining_date = new
    link.start_date = new


def _check_joinable(batch: Batch, start: date) -> None:
    if batch.status != BatchStatus.ACTIVE:
        raise Invalid(f"{batch.name} is not active, so learners can't be added to it")
    if start < batch.start_date or start > batch.end_date:
        raise Invalid(f"The start date must be inside the batch dates "
                      f"({batch.start_date:%d %b %Y} – {batch.end_date:%d %b %Y})")


def create_learner(db: Session, data) -> tuple[Learner, str]:
    batch = get_batch(db, data.batch_id) if data.batch_id else None
    start = data.start_date or (_default_start(batch) if batch else academy_today())
    if batch:
        _check_joinable(batch, start)
    password = temp_password()
    u = _new_user(db, data, Role.LEARNER, password)
    lr = Learner(user_id=u.id, learner_code=next_code(db, Learner.learner_code, "LRN", 4), joining_date=start)
    db.add(lr)
    db.flush()
    if batch:
        db.add(LearnerBatch(learner_id=lr.id, batch_id=batch.id, start_date=start))
    db.commit()
    return lr, password


def assign(db: Session, lr: Learner, batch_id: int, start: date) -> Learner:
    """First batch for a learner with no current batch. Moving between batches is a transfer."""
    if current_link(db, lr.id):
        raise Conflict("This learner is already in a batch. Use transfer to move them.")
    batch = get_batch(db, batch_id)
    _check_joinable(batch, start)
    last = db.scalar(select(func.max(LearnerBatch.end_date)).where(LearnerBatch.learner_id == lr.id))
    if last and start <= last:
        raise Invalid(f"The start date must be after their last batch ended ({last:%d %b %Y})")
    db.add(LearnerBatch(learner_id=lr.id, batch_id=batch.id, start_date=start))
    db.commit()
    return lr


def transfer(db: Session, lr: Learner, to_batch_id: int, effective: date) -> Learner:
    """Close the current link the day before `effective`, open a new one from `effective`.

    Old attendance and leave rows keep their old batch_id, so history stays with the old batch.
    Refused if the old batch already has marks or live leave on/after the effective date.
    """
    link = current_link(db, lr.id)
    if link is None:
        raise Conflict("This learner is not in a batch yet. Use assign instead.")
    if link.batch_id == to_batch_id:
        raise Invalid("The learner is already in that batch")
    to_batch = get_batch(db, to_batch_id)
    _check_joinable(to_batch, effective)
    if effective <= link.start_date:
        raise Invalid(f"The transfer date must be after they joined the current batch ({link.start_date:%d %b %Y})")
    marks = db.scalar(select(func.count(Attendance.id)).where(
        Attendance.learner_id == lr.id, Attendance.batch_id == link.batch_id, Attendance.date >= effective))
    if marks:
        raise Conflict(f"They already have {marks} attendance mark(s) in the old batch on or after "
                       f"{effective:%d %b}. Pick a later transfer date.", details={"marks": marks})
    leaves = db.scalars(select(LeaveApplication).where(
        LeaveApplication.learner_id == lr.id, LeaveApplication.batch_id == link.batch_id,
        LeaveApplication.status.in_([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
        LeaveApplication.to_date >= effective)).all()
    if leaves:
        raise Conflict("They have pending or approved leave in the old batch after the transfer date. "
                       "Decide or revoke it first.", details={"leave_ids": [lv.id for lv in leaves]})
    link.end_date = effective - timedelta(days=1)
    db.flush()  # free the "one active batch" slot before opening the new link
    db.add(LearnerBatch(learner_id=lr.id, batch_id=to_batch.id, start_date=effective))
    db.commit()
    return lr


def bulk_deactivate(db: Session, learner_ids: list[int]) -> int:
    users = db.scalars(select(User).join(Learner, Learner.user_id == User.id)
                       .where(Learner.id.in_(learner_ids), User.is_active.is_(True))).all()
    for u in users:
        u.is_active = False
    db.commit()
    return len(users)


# ---------- CSV import ----------

HEADER_ALIASES = {"name": "full_name", "full_name": "full_name", "full name": "full_name",
                  "email": "email", "mobile": "mobile", "phone": "mobile", "batch": "batch"}


def import_learners_csv(db: Session, raw: bytes, default_batch_id: int | None) -> dict:
    """Columns: name, email, mobile (optional), batch (optional: batch code or name).

    Good rows are created; bad rows are rejected with every reason that applies. A file with a
    missing required column, or more than MAX_IMPORT_ROWS rows, is refused as a whole.
    """
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise Invalid("The file is not UTF-8 text. Save it as CSV UTF-8 and try again.")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise Invalid("The file is empty")
    columns = {h: HEADER_ALIASES.get(h.strip().lower()) for h in reader.fieldnames}
    present = set(columns.values())
    missing = {"full_name", "email"} - present
    if missing:
        raise Invalid(f"Missing column(s): {', '.join(sorted('name' if m == 'full_name' else m for m in missing))}. "
                      "Expected: name, email, mobile, batch")
    rows = list(reader)
    if not rows:
        raise Invalid("The file has a header but no learners")
    if len(rows) > MAX_IMPORT_ROWS:
        raise Invalid(f"At most {MAX_IMPORT_ROWS} learners per file. Split it and import in parts.")

    default_batch = get_batch(db, default_batch_id) if default_batch_id else None
    batches = {b.code.lower(): b for b in db.scalars(select(Batch))}
    batches |= {b.name.lower(): b for b in batches.values()}
    existing = {e.lower() for e in db.scalars(select(User.email))}
    seen: dict[str, int] = {}

    created, rejected = [], []
    next_num = int(next_code(db, Learner.learner_code, "LRN", 4).split("-")[1])
    for i, raw_row in enumerate(rows, start=2):
        row = {columns[k]: (v or "").strip() for k, v in raw_row.items() if k in columns and columns[k]}
        name, email, mobile, batch_ref = (row.get("full_name", ""), row.get("email", "").lower(),
                                          row.get("mobile", ""), row.get("batch", ""))
        reasons = []
        if len(name) < 2:
            reasons.append("Name is missing")
        if not email:
            reasons.append("Email is missing")
        else:
            try:
                validate_email(email, check_deliverability=False)
            except EmailNotValidError:
                reasons.append("Email is not valid")
            if email in seen:
                reasons.append(f"Same email as row {seen[email]}")
            elif email in existing:
                reasons.append("Email is already registered")
        if mobile and not MOBILE_RE.match(mobile.replace(" ", "")):
            reasons.append("Mobile must be 10 to 15 digits")
        batch = default_batch
        if batch_ref:
            batch = batches.get(batch_ref.lower())
            if batch is None:
                reasons.append(f"No batch called {batch_ref}")
        if batch is not None and batch.status != BatchStatus.ACTIVE:
            reasons.append(f"{batch.name} is not active")
        elif batch is not None and _default_start(batch) > batch.end_date:
            reasons.append(f"{batch.name} has already ended")
        if email:
            seen.setdefault(email, i)
        if reasons:
            rejected.append({"row": i, "email": email or None, "reasons": reasons})
            continue

        password = temp_password()
        u = User(email=email, full_name=name, mobile=mobile.replace(" ", "") or None, role=Role.LEARNER,
                 password_hash=hash_password(password, temporary=True), must_change_password=True)
        db.add(u)
        db.flush()
        start = _default_start(batch) if batch else academy_today()
        lr = Learner(user_id=u.id, learner_code=f"LRN-{next_num:04d}", joining_date=start)
        next_num += 1
        db.add(lr)
        db.flush()
        if batch:
            db.add(LearnerBatch(learner_id=lr.id, batch_id=batch.id, start_date=start))
        existing.add(email)
        created.append({"row": i, "learner_code": lr.learner_code, "full_name": name, "email": email,
                        "batch_name": batch.name if batch else None, "temp_password": password})
    db.commit()
    return {"created": created, "rejected": rejected}
