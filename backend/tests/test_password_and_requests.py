"""Password reset (email link + admin), the admin Requests queue, leave preview and history."""
import itertools
import re
from datetime import date, datetime, timedelta, timezone

import pytest

from app.db import SessionLocal
from app.models import PasswordResetToken
from app.services import mailer
from app.services.calendar import academy_today
from tests.conftest import apply_leave

_n = itertools.count(1)


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(mailer, "send_email", lambda to, subject, body: sent.append((to, subject, body)))
    return sent


def new_account(client, as_admin):
    email = f"reset.user{next(_n)}@calibo-test.demo"
    r = client.post("/api/trainers", headers=as_admin, json={"full_name": "Reset User", "email": email})
    return email, r.json()


def token_from(body):
    return re.search(r"token=([\w-]+)", body).group(1)


def test_reset_link_works_once(client, as_admin, outbox):
    email, _ = new_account(client, as_admin)
    r = client.post("/api/auth/forgot-password", json={"email": email.upper()})
    assert r.status_code == 200 and len(outbox) == 1 and outbox[0][0] == email
    token = token_from(outbox[0][2])
    assert client.get("/api/auth/reset-password/check", params={"token": token}).json() == {"valid": True}

    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "NewPass#2026"}).status_code == 204
    login = client.post("/api/auth/login", json={"login": email, "password": "NewPass#2026"})
    assert login.status_code == 200 and login.json()["user"]["must_change_password"] is False
    again = client.post("/api/auth/reset-password", json={"token": token, "new_password": "Other#2026x"})
    assert again.status_code == 422


def test_unknown_email_gets_same_reply_and_no_email(client, outbox):
    known = client.post("/api/auth/forgot-password", json={"email": "priya@calibo.demo"}).json()
    unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@calibo-test.demo"}).json()
    assert known == unknown
    assert [to for to, _, _ in outbox] == ["priya@calibo.demo"]


def test_expired_link_is_refused(client, as_admin, outbox):
    email, _ = new_account(client, as_admin)
    client.post("/api/auth/forgot-password", json={"email": email})
    token = token_from(outbox[-1][2])
    with SessionLocal() as db:
        for row in db.query(PasswordResetToken).all():
            row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    assert client.get("/api/auth/reset-password/check", params={"token": token}).status_code == 422
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "NewPass#2026"}).status_code == 422


def test_admin_reset_gives_working_temp_password(client, as_admin, as_ravi):
    email, created = new_account(client, as_admin)
    uid = created["trainer"]["user_id"]
    assert client.post(f"/api/users/{uid}/reset-password", headers=as_ravi).status_code == 403
    r = client.post(f"/api/users/{uid}/reset-password", headers=as_admin)
    temp = r.json()["temp_password"]
    assert temp != created["temp_password"]
    login = client.post("/api/auth/login", json={"login": email, "password": temp})
    assert login.status_code == 200 and login.json()["user"]["must_change_password"] is True


def test_no_email_access_request_is_resolved_by_admin(client, as_admin):
    email, _ = new_account(client, as_admin)
    reply = client.post("/api/auth/request-admin-reset", json={"login": email, "note": "Lost my phone"}).json()
    assert reply == client.post("/api/auth/request-admin-reset", json={"login": "ghost@calibo-test.demo"}).json()
    pending = [x for x in client.get("/api/requests", params={"status": "PENDING"}, headers=as_admin).json()
               if x["target_user_email"] == email]
    assert len(pending) == 1  # asking twice doesn't queue twice
    client.post("/api/auth/request-admin-reset", json={"login": email})
    r = client.post(f"/api/requests/{pending[0]['id']}/resolve", json={"note": "Shared on call"}, headers=as_admin)
    assert r.status_code == 200 and r.json()["status"] == "RESOLVED"
    assert client.post("/api/auth/login", json={"login": email, "password": r.json()["temp_password"]}).status_code == 200
    assert client.post(f"/api/requests/{pending[0]['id']}/resolve", json={}, headers=as_admin).status_code == 409


def test_trainer_old_day_request_scope_and_dismiss(client, as_ravi, as_anita, as_admin):
    ravi_batch = client.get("/api/batches", headers=as_ravi).json()[0]
    body = {"batch_id": ravi_batch["id"], "date": (academy_today() - timedelta(days=12)).isoformat(),
            "note": "Rahul was marked absent but attended"}
    assert client.post("/api/requests/old-day-mark", json=body, headers=as_anita).status_code == 404
    r = client.post("/api/requests/old-day-mark", json=body, headers=as_ravi)
    assert r.status_code == 201
    assert [x["id"] for x in client.get("/api/requests", headers=as_anita).json()] == []
    assert r.json()["id"] in [x["id"] for x in client.get("/api/requests", headers=as_ravi).json()]
    d = client.post(f"/api/requests/{r.json()['id']}/dismiss", json={"note": "Already fixed"}, headers=as_admin)
    assert d.json()["status"] == "DISMISSED" and d.json()["temp_password"] is None
    notes = client.get("/api/notifications", headers=as_ravi).json()
    assert any(n["title"] == "Correction request dismissed" for n in notes)


def test_leave_preview_counts_class_days_and_explains_problems(client, as_priya):
    start = academy_today() + timedelta(days=50)
    r = client.post("/api/leaves/preview", headers=as_priya, json={
        "leave_type": "FULL_DAY", "from_date": start.isoformat(), "to_date": (start + timedelta(days=6)).isoformat()})
    # Priya's batch meets Mon/Wed/Fri + Saturday: 4 class days in any 7 (fewer if a holiday falls inside).
    assert r.json()["ok"] and 3 <= r.json()["class_day_count"] <= 4
    assert {date.fromisoformat(d).weekday() for d in r.json()["class_days"]} <= {0, 2, 4, 5}
    bad = client.post("/api/leaves/preview", headers=as_priya, json={
        "leave_type": "HALF_DAY", "from_date": start.isoformat(), "to_date": (start + timedelta(days=1)).isoformat()})
    assert bad.json() == {"ok": False, "problem": "A half-day leave is for a single date",
                          "class_days": [], "class_day_count": 0}


def test_leave_history_timeline_and_scope(client, as_priya, as_ravi, as_anita):
    lv = apply_leave(client, as_priya, 55)
    client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": False, "remarks": "Exam week"}, headers=as_ravi)
    rows = client.get(f"/api/leaves/{lv['id']}/history", headers=as_priya).json()
    assert [x["action"] for x in rows] == ["SUBMITTED", "REJECTED"]
    assert rows[1]["actor_name"] == "Ravi Shankar" and rows[1]["remarks"] == "Exam week"
    assert client.get(f"/api/leaves/{lv['id']}/history", headers=as_anita).status_code == 404
