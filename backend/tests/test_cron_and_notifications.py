"""11:00 IST unmarked check (CRON_SECRET header, once per day per batch per person) and notifications."""
import itertools
from datetime import datetime, time, timedelta

import pytest

from app.core.config import get_settings
from app.services import cron_service
from app.services.calendar import academy_now, academy_today

_n = itertools.count(1)


@pytest.fixture
def cron(monkeypatch):
    monkeypatch.setattr(get_settings(), "cron_secret", "test-cron-secret")

    def at(hh, mm):
        moment = datetime.combine(academy_today(), time(hh, mm), tzinfo=academy_now().tzinfo)
        monkeypatch.setattr(cron_service, "academy_now", lambda: moment)
    return at


@pytest.fixture
def unmarked_batch(client, as_admin):
    """A batch with a class today (extra class day, so it holds even on a Sunday or holiday) and a trainer."""
    today, k = academy_today(), next(_n)
    t = client.post("/api/trainers", headers=as_admin,
                    json={"full_name": "Cron Trainer", "email": f"cron.trainer{k}@calibo-test.demo"}).json()
    b = client.post("/api/batches", headers=as_admin, json={
        "name": f"Cron batch {k}", "course_name": "Cron", "start_date": (today - timedelta(days=5)).isoformat(),
        "end_date": (today + timedelta(days=30)).isoformat(), "trainer_ids": [t["trainer"]["trainer_id"]]}).json()
    client.post("/api/holidays", headers=as_admin, json={
        "date": today.isoformat(), "name": "Cron class", "batch_id": b["id"], "kind": "EXTRA_CLASS"})
    client.post("/api/learners", headers=as_admin, json={
        "full_name": "Cron Learner", "email": f"cron.learner{k}@calibo-test.demo", "batch_id": b["id"],
        "start_date": b["start_date"]})
    login = client.post("/api/auth/login", json={"login": f"cron.trainer{k}@calibo-test.demo",
                                                 "password": t["temp_password"]}).json()
    return b, {"Authorization": f"Bearer {login['access_token']}"}


def call(client, secret="test-cron-secret"):
    headers = {"X-Cron-Secret": secret} if secret else {}
    return client.post("/api/cron/unmarked-check", headers=headers)


def test_cron_disabled_without_secret_configured(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "cron_secret", "")
    assert call(client).status_code == 404


def test_cron_rejects_wrong_or_missing_secret(client, cron):
    assert call(client, "nope").status_code == 401
    assert call(client, None).status_code == 401


def test_cron_does_nothing_before_11(client, cron, unmarked_batch):
    cron(10, 59)
    r = call(client).json()
    assert r["ran"] is False and r["notified"] == 0


def test_cron_notifies_once_per_day(client, cron, unmarked_batch, as_admin):
    batch, trainer_headers = unmarked_batch
    cron(11, 5)
    first = call(client).json()
    assert first["ran"] is True
    assert batch["id"] in [x["batch_id"] for x in first["not_marked"]]
    trainer_notes = client.get("/api/notifications", headers=trainer_headers).json()
    assert [n["kind"] for n in trainer_notes] == ["BATCH_NOT_MARKED"]
    assert any(n["title"] == f"{batch['name']} not marked yet"
               for n in client.get("/api/notifications", headers=as_admin).json())
    assert call(client).json()["notified"] == 0  # second run the same day: nobody is told twice
    assert len(client.get("/api/notifications", headers=trainer_headers).json()) == 1


def test_fully_marked_batch_is_not_reported(client, cron, unmarked_batch, as_admin):
    batch, trainer_headers = unmarked_batch
    roster = client.get("/api/attendance/roster", params={"batch_id": batch["id"]}, headers=trainer_headers).json()
    client.post("/api/attendance/mark", headers=trainer_headers, json={
        "batch_id": batch["id"], "date": roster["date"],
        "entries": [{"learner_id": r["learner_id"], "status": "PRESENT"} for r in roster["rows"]]})
    cron(11, 30)
    assert batch["id"] not in [x["batch_id"] for x in call(client).json()["not_marked"]]


def test_notifications_read_one_and_count(client, as_priya, as_ravi):
    notes = client.get("/api/notifications", headers=as_priya).json()
    assert notes
    count = client.get("/api/notifications/unread-count", headers=as_priya).json()["unread"]
    unread = next(n for n in notes if not n["is_read"])
    assert client.post(f"/api/notifications/{unread['id']}/read", headers=as_ravi).status_code == 404
    assert client.post(f"/api/notifications/{unread['id']}/read", headers=as_priya).status_code == 204
    assert client.get("/api/notifications/unread-count", headers=as_priya).json()["unread"] == count - 1
    client.post("/api/notifications/read-all", headers=as_priya)
    assert client.get("/api/notifications", params={"unread_only": True}, headers=as_priya).json() == []
