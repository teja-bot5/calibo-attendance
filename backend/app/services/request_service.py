"""Admin requests: password resets users can't do by email, and trainer corrections for days
outside the trainer edit window. The admin resolves or dismisses each one."""
from datetime import date, datetime, timezone

from sqlalchemy import case, select
from sqlalchemy.orm import Session, joinedload

from app.models import AdminRequest, Batch, RequestStatus, RequestType, Role, User
from app.services import auth_service
from app.services.calendar import academy_today
from app.services.errors import Conflict, Invalid, NotFound
from app.services.notify import notify


def request_old_day_mark(db: Session, trainer: User, batch_id: int, d: date, note: str) -> AdminRequest:
    batch = db.get(Batch, batch_id)
    if batch is None:
        raise NotFound("Batch not found")
    if d > academy_today():
        raise Invalid("That date is in the future")
    if d < batch.start_date or d > batch.end_date:
        raise Invalid("That date is outside the batch dates")
    req = AdminRequest(type=RequestType.OLD_DAY_MARK, requested_by=trainer.id, batch_id=batch_id, target_date=d,
                       note=note.strip())
    db.add(req)
    db.flush()
    for admin_id in db.scalars(select(User.id).where(User.role == Role.ADMIN, User.is_active.is_(True))):
        notify(db, admin_id, f"Correction asked by {trainer.full_name}",
               f"{batch.name} · {d:%d %b} · {note.strip()}", "/admin/requests", kind="OLD_DAY_MARK_REQUESTED")
    db.commit()
    return req


def request_out(r: AdminRequest, batch_name: str | None) -> dict:
    """login_tried: for PASSWORD_RESET, the sign-in of the account that asked (a request is only ever
    created for a matched account, so this is its email); None for other types. Always present."""
    login_tried = r.target_user.email if r.type == RequestType.PASSWORD_RESET and r.target_user else None
    return {
        "id": r.id, "type": r.type, "status": r.status, "note": r.note, "created_at": r.created_at,
        "login_tried": login_tried,
        "requested_by_name": r.requester.full_name if r.requester else None,
        "target_user_id": r.target_user_id,
        "target_user_name": r.target_user.full_name if r.target_user else None,
        "target_user_email": r.target_user.email if r.target_user else None,
        "batch_id": r.batch_id, "batch_name": batch_name, "target_date": r.target_date,
        "resolved_by_name": r.resolver.full_name if r.resolver else None,
        "resolved_at": r.resolved_at, "resolution_note": r.resolution_note,
    }


def list_requests(db: Session, status: RequestStatus | None, requested_by: int | None = None,
                  type: RequestType | None = None) -> list[dict]:
    stmt = (select(AdminRequest, Batch.name).outerjoin(Batch, Batch.id == AdminRequest.batch_id)
            .options(joinedload(AdminRequest.requester), joinedload(AdminRequest.target_user),
                     joinedload(AdminRequest.resolver))
            .order_by(case((AdminRequest.status == RequestStatus.PENDING, 0), else_=1),
                      AdminRequest.created_at.desc()))
    if status:
        stmt = stmt.where(AdminRequest.status == status)
    if requested_by is not None:
        stmt = stmt.where(AdminRequest.requested_by == requested_by)
    if type is not None:
        stmt = stmt.where(AdminRequest.type == type)
    return [request_out(r, name) for r, name in db.execute(stmt).unique()]


def resolve(db: Session, admin: User, request_id: int, dismiss: bool, note: str | None) -> dict:
    """Resolving a PASSWORD_RESET issues a temporary password (returned once).
    Resolving an OLD_DAY_MARK just closes it: the admin makes the correction with POST /attendance/mark."""
    req = db.get(AdminRequest, request_id)
    if req is None:
        raise NotFound("Request not found")
    if req.status != RequestStatus.PENDING:
        raise Conflict(f"This request is already {req.status.value.lower()}")
    password = None
    if not dismiss and req.type == RequestType.PASSWORD_RESET and req.target_user_id:
        _, password = auth_service.admin_reset_password(db, req.target_user_id)
    req.status = RequestStatus.DISMISSED if dismiss else RequestStatus.RESOLVED
    req.resolved_by = admin.id
    req.resolved_at = datetime.now(timezone.utc)
    req.resolution_note = (note or "").strip() or None
    if req.type == RequestType.OLD_DAY_MARK and req.requested_by:
        word = "dismissed" if dismiss else "done"
        notify(db, req.requested_by, f"Correction request {word}",
               f"{req.target_date:%d %b}" + (f" · {req.resolution_note}" if req.resolution_note else ""),
               "/trainer/history", kind="OLD_DAY_MARK_RESOLVED")
    db.commit()
    batch_name = db.get(Batch, req.batch_id).name if req.batch_id else None
    return request_out(req, batch_name) | {"temp_password": password}
