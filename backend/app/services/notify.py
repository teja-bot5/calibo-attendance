from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Notification


def notify(
    db: Session, user_id: int, title: str, body: str = "", link: str | None = None,
    *, kind: str = "GENERAL", dedupe_key: str | None = None,
) -> bool:
    """Queue an in-app notification. Caller commits.

    With a dedupe_key, a second call with the same key is skipped (returns False), so a job that
    runs twice (e.g. the 11:00 IST unmarked check) never notifies twice.
    """
    if dedupe_key is not None:
        if db.scalar(select(Notification.id).where(Notification.dedupe_key == dedupe_key)):
            return False
        if any(isinstance(o, Notification) and o.dedupe_key == dedupe_key for o in db.new):
            return False
    db.add(Notification(user_id=user_id, kind=kind, title=title, body=body, link=link, dedupe_key=dedupe_key))
    return True
