"""Posted sessions: class, revision, masterclass and office day (what's on, when, and what to bring)."""
from datetime import date

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db import get_db
from app.models import Role, SessionType, User
from app.schemas.sessions import SessionCreate, SessionOut, SessionUpdate
from app.services import session_service as svc

router = APIRouter(prefix="/api/sessions", tags=["sessions"])
staff = require_roles(Role.ADMIN, Role.TRAINER)


@router.get("", response_model=list[SessionOut])
def list_sessions(start: date | None = None, end: date | None = None, batch_id: int | None = None,
                  college: str | None = None, type: SessionType | None = None,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Earliest first; default window is today + 5 weeks.
    Admin: all. Trainer: own batches + all-batch posts of their colleges. Learner: current batch + its
    college's all-batch posts. batch_id = what applies to that batch (a batch the caller can't see → empty)."""
    rows = svc.list_sessions(db, user, start=start, end=end, batch_id=batch_id, college=college, type=type)
    return svc.outs(db, rows, user)


@router.get("/{session_id}", response_model=SessionOut)
def get_session(session_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return svc.outs(db, [svc.get_visible(db, user, session_id)], user)[0]


@router.post("", response_model=list[SessionOut], status_code=201)
def create_sessions(body: SessionCreate, user: User = Depends(staff), db: Session = Depends(get_db)):
    """One row per batch in batch_ids, or (admin only) all_batches=true + college for one all-batch row.
    Trainers may only pick their own batches."""
    return svc.outs(db, svc.create_sessions(db, user, body), user)


@router.patch("/{session_id}", response_model=SessionOut)
def update_session(session_id: int, body: SessionUpdate, user: User = Depends(staff),
                   db: Session = Depends(get_db)):
    """Trainer: own batches' sessions only; an all-batch session is the admin's (403)."""
    return svc.outs(db, [svc.update_session(db, user, session_id, body)], user)[0]


@router.delete("/{session_id}", status_code=204)
def delete_session(session_id: int, user: User = Depends(staff), db: Session = Depends(get_db)):
    svc.delete_session(db, user, session_id)
    return Response(status_code=204)
