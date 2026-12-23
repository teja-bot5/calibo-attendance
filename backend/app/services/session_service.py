"""Posted sessions: who may see and change which ones.

Scope
  Admin    every session; posts to one batch, several, or all batches of a college.
  Trainer  sessions of their own batches + all-batch sessions of those batches' colleges.
           Creates / edits / deletes only rows of their own batches (an all-batch row is the admin's).
  Learner  read only: their current batch's sessions + all-batch sessions of its college.
Anything outside a person's scope is a 404, as elsewhere in the API.
"""
from datetime import date, timedelta

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import trainer_batch_ids
from app.models import Batch, ClassSession, LearnerBatch, Role, SessionType, User
from app.services.calendar import academy_today, is_working_day
from app.services.errors import Forbidden, Invalid, NotFound

DEFAULT_WINDOW_DAYS = 35


# ---------- scope ----------

def current_batch(db: Session, user: User) -> Batch | None:
    """The learner's batch today (open assignment that has started)."""
    if user.learner is None:
        return None
    today = academy_today()
    link = db.scalar(select(LearnerBatch).where(
        LearnerBatch.learner_id == user.learner.id, LearnerBatch.start_date <= today,
        or_(LearnerBatch.end_date.is_(None), LearnerBatch.end_date >= today),
    ).order_by(LearnerBatch.start_date.desc()))
    return db.get(Batch, link.batch_id) if link else None


def _scope_clause(db: Session, user: User):
    """A WHERE clause for the sessions this person may see, or None for everything (admin)."""
    if user.role == Role.ADMIN:
        return None
    if user.role == Role.TRAINER:
        ids = trainer_batch_ids(db, user)
        if not ids:
            return ClassSession.id.is_(None)
        colleges = set(db.scalars(select(Batch.college).where(Batch.id.in_(ids))))
        return or_(ClassSession.batch_id.in_(ids),
                   and_(ClassSession.batch_id.is_(None), ClassSession.college.in_(colleges)))
    batch = current_batch(db, user)
    if batch is None:
        return ClassSession.id.is_(None)
    return or_(ClassSession.batch_id == batch.id,
               and_(ClassSession.batch_id.is_(None), ClassSession.college == batch.college))


def _can_edit(user: User, s: ClassSession, own: set[int] | None) -> bool:
    if user.role == Role.ADMIN:
        return True
    return user.role == Role.TRAINER and s.batch_id is not None and s.batch_id in (own or set())


# ---------- out ----------

def session_out(db: Session, s: ClassSession, user: User, own: set[int] | None = None) -> dict:
    batch = db.get(Batch, s.batch_id) if s.batch_id else None
    creator = db.get(User, s.created_by) if s.created_by else None
    return {
        "id": s.id, "college": batch.college if batch else s.college, "batch_id": s.batch_id,
        "batch_code": batch.code if batch else None, "batch_name": batch.name if batch else None,
        "type": s.type, "date": s.date, "start_time": s.start_time, "end_time": s.end_time, "title": s.title,
        "topics": [t for t in (s.topics or "").split("\n") if t.strip()], "details": s.details,
        "created_by_name": creator.full_name if creator else None, "created_at": s.created_at,
        "can_edit": _can_edit(user, s, own),
    }


def outs(db: Session, rows: list[ClassSession], user: User) -> list[dict]:
    own = trainer_batch_ids(db, user) if user.role == Role.TRAINER else None
    return [session_out(db, s, user, own) for s in rows]


# ---------- read ----------

def list_sessions(db: Session, user: User, *, start: date | None, end: date | None, batch_id: int | None,
                  college: str | None, type: SessionType | None) -> list[ClassSession]:
    """Sessions between start and end (default: today + 5 weeks), earliest first.
    batch_id: sessions that apply to that batch (its own + all-batch ones of its college)."""
    start = start or academy_today()
    end = end or start + timedelta(days=DEFAULT_WINDOW_DAYS)
    if end < start:
        raise Invalid("The end date must be on or after the start date")
    if (end - start).days > 400:
        raise Invalid("Ask for at most about a year at a time")
    stmt = (select(ClassSession).outerjoin(Batch, Batch.id == ClassSession.batch_id)
            .where(ClassSession.date.between(start, end))
            .order_by(ClassSession.date, ClassSession.start_time, ClassSession.id))
    scope = _scope_clause(db, user)
    if scope is not None:
        stmt = stmt.where(scope)
    if batch_id is not None:
        b = db.get(Batch, batch_id)
        if b is None:
            raise NotFound("Batch not found")
        stmt = stmt.where(or_(ClassSession.batch_id == batch_id,
                              and_(ClassSession.batch_id.is_(None), ClassSession.college == b.college)))
    if college:
        c = college.strip().lower()
        stmt = stmt.where(or_(func.lower(Batch.college) == c,
                              and_(ClassSession.batch_id.is_(None), func.lower(ClassSession.college) == c)))
    if type is not None:
        stmt = stmt.where(ClassSession.type == type)
    return list(db.scalars(stmt))


def get_visible(db: Session, user: User, session_id: int) -> ClassSession:
    stmt = select(ClassSession).where(ClassSession.id == session_id)
    scope = _scope_clause(db, user)
    if scope is not None:
        stmt = stmt.where(scope)
    s = db.scalar(stmt)
    if s is None:
        raise NotFound("Session not found")
    return s


def _get_editable(db: Session, user: User, session_id: int) -> ClassSession:
    s = get_visible(db, user, session_id)
    if user.role == Role.TRAINER and s.batch_id is None:
        raise Forbidden("This session is for every batch. Only the admin can change it.")
    if not _can_edit(user, s, trainer_batch_ids(db, user) if user.role == Role.TRAINER else None):
        raise NotFound("Session not found")
    return s


# ---------- write ----------

def _join_topics(topics: list[str]) -> str | None:
    return "\n".join(topics) or None


# A Class or Revision is a lesson, so it can only sit on one of the batch's class days. Office days and
# MasterClasses may fall on any day. Without this, "Coming up" could show a Class on a day the calendar,
# the roll call and the leave form all treat as no class.
LESSON_TYPES = (SessionType.CLASS, SessionType.REVISION)


def _check_lesson_day(db: Session, batch: Batch, type: SessionType, d) -> None:
    if type in LESSON_TYPES and not is_working_day(db, batch, d):
        raise Invalid(
            f"{d:%a %d %b} isn't a class day for {batch.name}. Post it as an Office day or MasterClass, "
            "or ask the admin to add it as an extra class day first."
        )


def create_sessions(db: Session, user: User, data) -> list[ClassSession]:
    rows: list[ClassSession] = []
    common = dict(type=data.type, date=data.date, start_time=data.start_time, end_time=data.end_time,
                  title=data.title.strip(), topics=_join_topics(data.topics),
                  details=(data.details or "").strip() or None, created_by=user.id)
    if data.all_batches:
        if user.role != Role.ADMIN:
            raise Forbidden("Only the admin can post to every batch")
        if not data.college:
            raise Invalid("Pick the college")
        college = data.college.strip()
        known = db.scalar(select(Batch.college).where(func.lower(Batch.college) == college.lower()).limit(1))
        if known is None:
            raise Invalid(f"No batches belong to {college}")
        rows.append(ClassSession(college=known, batch_id=None, **common))
    else:
        own = trainer_batch_ids(db, user) if user.role == Role.TRAINER else None
        for bid in dict.fromkeys(data.batch_ids):
            batch = db.get(Batch, bid)
            if batch is None or (own is not None and bid not in own):
                raise NotFound("Batch not found")
            if data.college and batch.college.lower() != data.college.strip().lower():
                raise Invalid(f"{batch.name} belongs to {batch.college}")
            _check_lesson_day(db, batch, data.type, data.date)
            rows.append(ClassSession(college=batch.college, batch_id=bid, **common))
    db.add_all(rows)
    db.commit()
    return rows


def update_session(db: Session, user: User, session_id: int, data) -> ClassSession:
    s = _get_editable(db, user, session_id)
    changes = data.model_dump(exclude_unset=True)
    for key in ("type", "date", "start_time", "end_time", "title"):
        if key in changes and changes[key] is None:
            raise Invalid(f"{key.replace('_', ' ').capitalize()} can't be empty")
    start = changes.get("start_time", s.start_time)
    end = changes.get("end_time", s.end_time)
    if start >= end:
        raise Invalid("The end time must be after the start time")
    if s.batch_id is not None and ("type" in changes or "date" in changes):
        _check_lesson_day(db, db.get(Batch, s.batch_id), changes.get("type", s.type), changes.get("date", s.date))
    if "topics" in changes:
        changes["topics"] = _join_topics(changes["topics"] or [])
    if "details" in changes:
        changes["details"] = (changes["details"] or "").strip() or None
    if "title" in changes:
        changes["title"] = changes["title"].strip()
    for key, value in changes.items():
        setattr(s, key, value)
    db.commit()
    return s


def delete_session(db: Session, user: User, session_id: int) -> None:
    db.delete(_get_editable(db, user, session_id))
    db.commit()
