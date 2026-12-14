"""Admin "Nudge" on Today: POST /api/batches/{id}/nudge tells the batch's trainers once a day."""
import itertools
from datetime import timedelta

import pytest

from app.services.calendar import academy_today

_n = itertools.count(1)


@pytest.fixture
def class_today(client, as_admin):
    """A batch with a class today (extra class day, so it holds on any weekday), a trainer and a learner."""
    today, k = academy_today(), next(_n)
    t = client.post("/api/trainers", headers=as_admin,
                    json={"full_name": "Nudge Trainer", "email": f"nudge.trainer{k}@calibo-test.demo"}).json()
    b = client.post("/api/batches", headers=as_admin, json={
        "name": f"Nudge batch {k}", "course_name": "Nudge", "start_date": (today - timedelta(days=5)).isoformat(),
        "end_date": (today + timedelta(days=30)).isoformat(), "trainer_ids": [t["trainer"]["trainer_id"]]}).json()
    client.post("/api/holidays", headers=as_admin, json={
        "date": today.isoformat(), "name": "Nudge class", "batch_id": b["id"], "kind": "EXTRA_CLASS"})
    client.post("/api/learners", headers=as_admin, json={
        "full_name": "Nudge Learner", "email": f"nudge.learner{k}@calibo-test.demo", "batch_id": b["id"],
        "start_date": b["start_date"]})
    login = client.post("/api/auth/login", json={"login": f"nudge.trainer{k}@calibo-test.demo",
                                                 "password": t["temp_password"]}).json()
    return b, {"Authorization": f"Bearer {login['access_token']}"}


def test_nudge_notifies_trainers_once_a_day(client, as_admin, class_today):
    batch, trainer = class_today
    r = client.post(f"/api/batches/{batch['id']}/nudge", headers=as_admin)
    assert r.status_code == 200, r.text
    assert r.json()["notified"] == 1 and r.json()["not_marked"] == 1
    notes = client.get("/api/notifications", headers=trainer).json()
    assert [n["title"] for n in notes] == [f"Roll call for {batch['name']}"]
    assert notes[0]["link"].startswith(f"/trainer/roll-call?batch={batch['id']}")
    again = client.post(f"/api/batches/{batch['id']}/nudge", headers=as_admin)
    assert again.status_code == 200 and again.json()["notified"] == 0
    assert len(client.get("/api/notifications", headers=trainer).json()) == 1


def test_nudge_refused_when_roll_call_is_done(client, as_admin, class_today):
    batch, trainer = class_today
    roster = client.get("/api/attendance/roster", params={"batch_id": batch["id"]}, headers=trainer).json()
    marks = [{"learner_id": r["learner_id"], "status": "PRESENT"} for r in roster["rows"]]
    saved = client.post("/api/attendance/mark", headers=trainer,
                        json={"batch_id": batch["id"], "date": roster["date"], "entries": marks})
    assert saved.status_code == 200, saved.text
    r = client.post(f"/api/batches/{batch['id']}/nudge", headers=as_admin)
    assert r.status_code == 409


def test_nudge_is_admin_only(client, class_today):
    batch, trainer = class_today
    assert client.post(f"/api/batches/{batch['id']}/nudge", headers=trainer).status_code == 403
    assert client.post("/api/batches/999999/nudge", headers=trainer).status_code == 403
