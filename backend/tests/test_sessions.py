"""Posted sessions + batches.college: who sees and who may change what."""
from datetime import timedelta

import pytest

from app.models.batches import DEFAULT_COLLEGE
from app.services.calendar import academy_today

def _lesson_day():
    """A Mon/Wed/Fri at least 3 days ahead that isn't Christmas: a class day for every seeded batch."""
    d = academy_today() + timedelta(days=3)
    while d.weekday() not in (0, 2, 4) or (d.month, d.day) == (12, 25):
        d += timedelta(days=1)
    return d


DAY = _lesson_day().isoformat()
OTHER_COLLEGE = "Test College of Engineering"


def batches(client, headers):
    return {b["name"]: b for b in client.get("/api/batches", headers=headers).json()}


def post(client, headers, **body):
    payload = {"type": "CLASS", "date": DAY, "start_time": "09:30", "end_time": "12:30", "title": "Joins"} | body
    return client.post("/api/sessions", headers=headers, json=payload)


@pytest.fixture
def names(client, as_admin):
    return batches(client, as_admin)


def test_batches_have_default_college_and_filter(client, as_admin, names):
    assert all(b["college"] == DEFAULT_COLLEGE for b in names.values())
    r = client.get("/api/batches", headers=as_admin, params={"college": DEFAULT_COLLEGE.lower()})
    assert len(r.json()) == len(names)
    r = client.get("/api/batches", headers=as_admin, params={"college": "Nowhere"})
    assert r.json() == []


def test_learners_filter_by_college(client, as_admin, names):
    """?college= keeps learners whose current batch is in that college (case-insensitive)."""
    everyone = client.get("/api/learners", headers=as_admin).json()
    r = client.get("/api/learners", headers=as_admin, params={"college": DEFAULT_COLLEGE.upper()})
    assert r.status_code == 200
    with_batch = [x for x in everyone if x["batch_id"]]
    assert 0 < len(r.json()) == len(with_batch)
    ai = names["AI Academy Batch-1"]
    client.patch(f"/api/batches/{ai['id']}", headers=as_admin, json={"college": OTHER_COLLEGE})
    try:
        other = client.get("/api/learners", headers=as_admin, params={"college": OTHER_COLLEGE}).json()
        ai_learners = client.get("/api/learners", headers=as_admin, params={"batch_id": ai["id"]}).json()
        assert {x["learner_id"] for x in other} == {x["learner_id"] for x in ai_learners} and other
    finally:
        client.patch(f"/api/batches/{ai['id']}", headers=as_admin, json={"college": DEFAULT_COLLEGE})
    assert client.get("/api/learners", headers=as_admin, params={"college": "Nowhere"}).json() == []


def test_admin_posts_to_several_batches_one_row_each(client, as_admin, names):
    ids = [names["DIET Path-1 Batch-1"]["id"], names["AI Academy Batch-1"]["id"]]
    r = post(client, as_admin, batch_ids=ids, topics=[" Inner join ", "", "Left join"], title="SQL joins")
    assert r.status_code == 201, r.text
    rows = r.json()
    assert [x["batch_id"] for x in rows] == ids
    assert rows[0]["topics"] == ["Inner join", "Left join"]
    assert rows[0]["college"] == DEFAULT_COLLEGE and rows[0]["can_edit"] is True
    for x in rows:
        assert client.delete(f"/api/sessions/{x['id']}", headers=as_admin).status_code == 204


def test_validation(client, as_admin, names):
    bid = names["DIET Path-1 Batch-1"]["id"]
    assert post(client, as_admin, batch_ids=[]).status_code == 422  # no target
    assert post(client, as_admin, batch_ids=[bid], all_batches=True, college=DEFAULT_COLLEGE).status_code == 422
    assert post(client, as_admin, batch_ids=[bid], start_time="12:30", end_time="09:30").status_code == 422
    assert post(client, as_admin, all_batches=True, college="Nowhere").status_code == 422
    assert post(client, as_admin, batch_ids=[999999]).status_code == 404


def test_learner_sees_own_batch_and_all_batch_posts_only(client, as_admin, as_priya, names):
    mine = names["DIET Path-2 Batch-1"]["id"]      # Priya's batch
    other = names["DIET Path-2 Batch-2"]["id"]
    a = post(client, as_admin, batch_ids=[mine], title="Mine").json()[0]
    b = post(client, as_admin, batch_ids=[other], title="Not mine").json()[0]
    c = post(client, as_admin, all_batches=True, college=DEFAULT_COLLEGE, type="MASTERCLASS",
             start_time="14:00", end_time="16:00", title="MasterClass: RAG").json()[0]
    assert c["batch_id"] is None
    try:
        seen = {x["id"] for x in client.get("/api/sessions", headers=as_priya).json()}
        assert a["id"] in seen and c["id"] in seen and b["id"] not in seen
        assert client.get(f"/api/sessions/{b['id']}", headers=as_priya).status_code == 404
        got = client.get(f"/api/sessions/{a['id']}", headers=as_priya).json()
        assert got["can_edit"] is False
        # Learners can't write.
        assert post(client, as_priya, batch_ids=[mine]).status_code == 403
        assert client.patch(f"/api/sessions/{a['id']}", headers=as_priya, json={"title": "Changed"}).status_code == 403
        assert client.delete(f"/api/sessions/{a['id']}", headers=as_priya).status_code == 403
    finally:
        for x in (a, b, c):
            client.delete(f"/api/sessions/{x['id']}", headers=as_admin)


def test_all_batch_post_stays_inside_its_college(client, as_admin, as_priya, as_kiran, names):
    """A post for every batch of another college reaches neither Priya nor Kiran."""
    ai = names["AI Academy Batch-1"]
    r = client.patch(f"/api/batches/{ai['id']}", headers=as_admin, json={"college": OTHER_COLLEGE})
    assert r.status_code == 200 and r.json()["college"] == OTHER_COLLEGE
    try:
        x = post(client, as_admin, all_batches=True, college=OTHER_COLLEGE, title="Other college only").json()[0]
        try:
            assert x["id"] not in {s["id"] for s in client.get("/api/sessions", headers=as_priya).json()}
            # Kiran teaches AI Academy B1 (other college) and DIET Path-2 B2 (default): sees it.
            assert x["id"] in {s["id"] for s in client.get("/api/sessions", headers=as_kiran).json()}
            only = client.get("/api/sessions", headers=as_admin, params={"college": OTHER_COLLEGE}).json()
            # The college-wide post plus the moved batch's own posts (seeded ones included), nothing else.
            assert x["id"] in {s["id"] for s in only}
            assert all(s["id"] == x["id"] or s["batch_id"] == ai["id"] for s in only)
        finally:
            client.delete(f"/api/sessions/{x['id']}", headers=as_admin)
    finally:
        client.patch(f"/api/batches/{ai['id']}", headers=as_admin, json={"college": DEFAULT_COLLEGE})


def test_trainer_scope(client, as_admin, as_ravi, as_anita, names):
    ravis = names["DIET Path-1 Batch-1"]["id"]
    anitas = names["DIET Path-2 Batch-2"]["id"]
    # Own batch: create, edit, delete.
    r = post(client, as_ravi, batch_ids=[ravis], title="Revision: loops", type="REVISION")
    assert r.status_code == 201, r.text
    own = r.json()[0]
    assert own["can_edit"] is True
    r = client.patch(f"/api/sessions/{own['id']}", headers=as_ravi,
                     json={"title": "Revision: loops & lists", "topics": ["for", "while"]})
    assert r.status_code == 200 and r.json()["topics"] == ["for", "while"]
    # Someone else's batch: can't post, can't see, can't touch.
    assert post(client, as_ravi, batch_ids=[anitas]).status_code == 404
    assert post(client, as_ravi, batch_ids=[ravis, anitas]).status_code == 404  # nothing half-created
    theirs = post(client, as_anita, batch_ids=[anitas], title="Anita's class").json()[0]
    assert client.get(f"/api/sessions/{theirs['id']}", headers=as_ravi).status_code == 404
    assert client.patch(f"/api/sessions/{theirs['id']}", headers=as_ravi, json={"title": "Changed"}).status_code == 404
    assert client.delete(f"/api/sessions/{theirs['id']}", headers=as_ravi).status_code == 404
    assert theirs["id"] not in {s["id"] for s in client.get("/api/sessions", headers=as_ravi).json()}
    # All batches: admin only; trainers see it but can't change it.
    assert post(client, as_ravi, all_batches=True, college=DEFAULT_COLLEGE).status_code == 403
    every = post(client, as_admin, all_batches=True, college=DEFAULT_COLLEGE, title="Office day briefing").json()[0]
    seen = {s["id"]: s for s in client.get("/api/sessions", headers=as_ravi).json()}
    assert every["id"] in seen and seen[every["id"]]["can_edit"] is False
    assert client.patch(f"/api/sessions/{every['id']}", headers=as_ravi, json={"title": "Changed"}).status_code == 403
    assert client.delete(f"/api/sessions/{every['id']}", headers=as_ravi).status_code == 403
    # Admin can change anything.
    assert client.patch(f"/api/sessions/{own['id']}", headers=as_admin, json={"end_time": "13:00"}).status_code == 200
    assert client.patch(f"/api/sessions/{own['id']}", headers=as_admin, json={"end_time": "09:00"}).status_code == 422
    for x in (own, theirs, every):
        assert client.delete(f"/api/sessions/{x['id']}", headers=as_admin).status_code == 204
    assert client.get(f"/api/sessions/{own['id']}", headers=as_admin).status_code == 404


def test_batch_filter_includes_all_batch_posts_and_window(client, as_admin, names):
    bid = names["DIET Path-1 Batch-1"]["id"]
    far_day = academy_today() + timedelta(days=60)
    while far_day.weekday() not in (0, 2, 4) or (far_day.month, far_day.day) == (12, 25):
        far_day += timedelta(days=1)  # still a class day for the batch
    far = far_day.isoformat()
    a = post(client, as_admin, batch_ids=[bid], title="Near").json()[0]
    b = post(client, as_admin, all_batches=True, college=DEFAULT_COLLEGE, title="Everyone").json()[0]
    c = post(client, as_admin, batch_ids=[bid], date=far, title="Far").json()[0]
    try:
        ids = [s["id"] for s in client.get("/api/sessions", headers=as_admin, params={"batch_id": bid}).json()]
        assert a["id"] in ids and b["id"] in ids and c["id"] not in ids  # default window is 5 weeks
        r = client.get("/api/sessions", headers=as_admin, params={"start": far, "end": far, "type": "CLASS"})
        assert [s["id"] for s in r.json()] == [c["id"]]
        assert client.get("/api/sessions", headers=as_admin, params={"start": far, "end": DAY}).status_code == 422
    finally:
        for x in (a, b, c):
            client.delete(f"/api/sessions/{x['id']}", headers=as_admin)


def test_class_session_only_on_a_class_day(client):
    """A Class/Revision on a non-class weekday is refused; an Office day there is fine."""
    from datetime import date, timedelta

    from tests.conftest import login
    h = login(client, "ravi.trainer@calibo.demo")
    batches = client.get("/api/attendance/my-batches", headers=h).json()
    bid = batches[0]["id"]
    d = date.today() + timedelta(days=1)
    while d.weekday() != 3:  # Thursday: not a class weekday for the seeded batches
        d += timedelta(days=1)
    body = {"batch_ids": [bid], "type": "CLASS", "date": d.isoformat(), "start_time": "09:30",
            "end_time": "12:30", "title": "Thursday class"}
    r = client.post("/api/sessions", json=body, headers=h)
    assert r.status_code == 422, r.text
    assert "isn't a class day" in r.text
    body["type"] = "OFFICE_DAY"
    r = client.post("/api/sessions", json=body, headers=h)
    assert r.status_code in (200, 201), r.text
    client.delete(f"/api/sessions/{r.json()[0]['id']}", headers=h)
