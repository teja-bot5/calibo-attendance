from sqlalchemy.orm import Session

from app.models import Notification


def notify(db: Session, user_id: int, title: str, body: str = "", link: str | None = None) -> None:
    """Queue an in-app notification. Caller commits. (Email/WhatsApp can hook in here later.)"""
    db.add(Notification(user_id=user_id, title=title, body=body, link=link))
