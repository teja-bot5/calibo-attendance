"""11:00 IST check (PRODUCT.md): tell trainers and admins about batches not fully marked on a class day.

Called by an external cron (e.g. cron-job.org or a Render cron) a little after 11:00 IST. Safe to
call any number of times: before 11:00 it does nothing, and each (day, batch, person) is notified
at most once thanks to the notification dedupe key.
"""
from datetime import datetime, time

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Batch, BatchStatus, Role, Trainer, TrainerBatch, User
from app.services.attendance_service import batch_period
from app.services.attendance_views import day_counts
from app.services.calendar import academy_now, is_working_day
from app.services.notify import notify

CHECK_AFTER = time(11, 0)


def unmarked_check(db: Session, now: datetime | None = None) -> dict:
    now = now or academy_now()
    today = now.date()
    if now.time() < CHECK_AFTER:
        return {"date": today, "ran": False, "reason": "Runs from 11:00 IST", "not_marked": [], "notified": 0}

    admins = list(db.scalars(select(User.id).where(User.role == Role.ADMIN, User.is_active.is_(True))))
    not_marked, sent = [], 0
    for batch in db.scalars(select(Batch).where(Batch.status == BatchStatus.ACTIVE).order_by(Batch.name)):
        if not is_working_day(db, batch, today):
            continue
        counts = day_counts(batch_period(db, batch, today, today), today)
        if counts["expected"] == 0 or counts["not_marked"] == 0:
            continue
        not_marked.append({"batch_id": batch.id, "name": batch.name, **counts})
        trainers = db.scalars(
            select(User.id).join(Trainer, Trainer.user_id == User.id)
            .join(TrainerBatch, TrainerBatch.trainer_id == Trainer.id)
            .where(TrainerBatch.batch_id == batch.id, User.is_active.is_(True))
        )
        body = f"{counts['not_marked']} of {counts['expected']} learners not marked yet for {today:%d %b}."
        for uid in trainers:
            sent += notify(db, uid, f"{batch.name} not marked yet", body,
                           f"/trainer/roll-call?batch={batch.id}&date={today}", kind="BATCH_NOT_MARKED",
                           dedupe_key=f"unmarked:{today}:{batch.id}:{uid}")
        for uid in admins:
            sent += notify(db, uid, f"{batch.name} not marked yet", body,
                           f"/admin/attendance?batch={batch.id}&date={today}", kind="BATCH_NOT_MARKED",
                           dedupe_key=f"unmarked:{today}:{batch.id}:{uid}")
    db.commit()
    return {"date": today, "ran": True, "reason": None, "not_marked": not_marked, "notified": sent}
