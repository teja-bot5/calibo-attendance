"""End-to-end checks of the BRD business rules through the real API."""
from datetime import timedelta

from app.services.calendar import academy_today


def batch_id(client, headers, name):
    return next(b["id"] for b in client.get("/api/attendance/my-batches", headers=headers).json() if b["name"] == name)


def last_working_roster(client, headers, bid, start_offset=0):
    """Most recent working day (today or earlier) for the batch."""
    d = academy_today() - timedelta(days=start_offset)
    for _ in range(10):
        r = client.get("/api/attendance/roster", params={"batch_id": bid, "date": d.isoformat()}, headers=headers)
        if r.json()["is_working_day"]:
            return r.json()
        d -= timedelta(days=1)
    raise AssertionError("no working day found")


def test_login_and_me(client, as_priya):
    me = client.get("/api/auth/me", headers=as_priya).json()
    assert me["role"] == "LEARNER" and me["full_name"] == "Priya Reddy"


def test_wrong_password_is_401(client):
    r = client.post("/api/auth/login", json={"login": "priya@calibo.demo", "password": "nope"})
    assert r.status_code == 401


def test_no_token_is_401(client):
    assert client.get("/api/attendance/my-batches").status_code == 401


def test_learner_cannot_use_staff_endpoints(client, as_priya):
    assert client.get("/api/attendance/my-batches", headers=as_priya).status_code == 403


def test_trainer_sees_only_assigned_batches(client, as_ravi, as_anita):
    ravi = {b["name"] for b in client.get("/api/attendance/my-batches", headers=as_ravi).json()}
    assert ravi == {"DIET Path-1 Batch-1", "DIET Path-2 Batch-1"}
    anita_batch = batch_id(client, as_anita, "DIET Path-2 Batch-2")
    r = client.get("/api/attendance/roster", params={"batch_id": anita_batch}, headers=as_ravi)
    assert r.status_code == 404  # not his batch


def test_mark_today_then_edit_is_audited(client, as_ravi):
    bid = batch_id(client, as_ravi, "DIET Path-1 Batch-1")
    roster = last_working_roster(client, as_ravi, bid)
    free = [r for r in roster["rows"] if r["approved_leave_id"] is None]
    entries = [{"learner_id": r["learner_id"], "status": "PRESENT"} for r in free]
    r = client.post("/api/attendance/mark", json={"batch_id": bid, "date": roster["date"], "entries": entries},
                    headers=as_ravi)
    assert r.status_code == 200, r.text
    # second submit with one change -> 1 updated, rest unchanged (no duplicates created)
    entries[0]["status"] = "LATE"
    r = client.post("/api/attendance/mark", json={"batch_id": bid, "date": roster["date"], "entries": entries},
                    headers=as_ravi)
    assert r.json()["updated"] == 1 and r.json()["created"] == 0


def test_on_leave_cannot_be_picked_by_hand(client, as_ravi):
    bid = batch_id(client, as_ravi, "DIET Path-1 Batch-1")
    roster = last_working_roster(client, as_ravi, bid)
    lid = roster["rows"][0]["learner_id"]
    r = client.post("/api/attendance/mark",
                    json={"batch_id": bid, "date": roster["date"], "entries": [{"learner_id": lid, "status": "ON_LEAVE"}]},
                    headers=as_ravi)
    assert r.status_code == 422


def test_future_date_rejected(client, as_ravi):
    bid = batch_id(client, as_ravi, "DIET Path-1 Batch-1")
    roster = last_working_roster(client, as_ravi, bid)
    lid = roster["rows"][0]["learner_id"]
    future = (academy_today() + timedelta(days=2)).isoformat()
    r = client.post("/api/attendance/mark",
                    json={"batch_id": bid, "date": future, "entries": [{"learner_id": lid, "status": "PRESENT"}]},
                    headers=as_ravi)
    assert r.status_code == 422


def test_trainer_correction_window(client, as_ravi):
    bid = batch_id(client, as_ravi, "DIET Path-1 Batch-1")
    roster = last_working_roster(client, as_ravi, bid, start_offset=10)
    lid = roster["rows"][0]["learner_id"]
    r = client.post("/api/attendance/mark",
                    json={"batch_id": bid, "date": roster["date"], "entries": [{"learner_id": lid, "status": "ABSENT"}]},
                    headers=as_ravi)
    assert r.status_code == 403


def test_admin_correction_needs_reason(client, as_admin):
    bid = batch_id(client, as_admin, "DIET Path-1 Batch-1")
    roster = last_working_roster(client, as_admin, bid, start_offset=10)
    row = next(r for r in roster["rows"] if r["status"] in ("PRESENT", "LATE") and not r["approved_leave_id"])
    body = {"batch_id": bid, "date": roster["date"], "entries": [{"learner_id": row["learner_id"], "status": "ABSENT"}]}
    assert client.post("/api/attendance/mark", json=body, headers=as_admin).status_code == 422
    body["reason"] = "Learner left after first hour, confirmed by trainer"
    assert client.post("/api/attendance/mark", json=body, headers=as_admin).status_code == 200


def test_leave_flow_apply_approve_reflects_in_attendance(client, as_priya, as_ravi):
    # apply: next working day after the seeded pending leave
    leaves = client.get("/api/leaves", headers=as_priya).json()
    assert {lv["status"] for lv in leaves} >= {"APPROVED", "PENDING"}
    start = academy_today() + timedelta(days=12)
    r = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "FULL_DAY", "from_date": start.isoformat(), "to_date": (start + timedelta(days=1)).isoformat(),
        "reason": "Cousin's engagement"})
    if r.status_code == 422 and "non-working" in r.text:  # landed on Sunday+holiday; shift
        start += timedelta(days=2)
        r = client.post("/api/leaves", headers=as_priya, json={
            "leave_type": "FULL_DAY", "from_date": start.isoformat(), "to_date": start.isoformat(),
            "reason": "Cousin's engagement"})
    assert r.status_code == 201, r.text
    lv = r.json()
    assert lv["status"] == "PENDING"

    # overlapping application is refused
    r2 = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "FULL_DAY", "from_date": lv["from_date"], "to_date": lv["to_date"], "reason": "dup dup dup"})
    assert r2.status_code == 409, r2.text

    # learner can't approve own leave
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_priya).status_code == 403

    # trainer approves -> roster on that date shows ON_LEAVE and locked
    r3 = client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True, "remarks": "ok"}, headers=as_ravi)
    assert r3.status_code == 200 and r3.json()["status"] == "APPROVED"
    roster = client.get("/api/attendance/roster", params={"batch_id": lv["batch_id"], "date": lv["from_date"]},
                        headers=as_ravi).json()
    row = next(x for x in roster["rows"] if x["full_name"] == "Priya Reddy")
    assert row["status"] == "ON_LEAVE" and row["approved_leave_id"] == lv["id"]

    # learner got notified
    notes = client.get("/api/notifications", headers=as_priya).json()
    assert any("approved" in n["title"].lower() for n in notes)


def test_reject_needs_remark_and_cancel_only_pending(client, as_priya, as_ravi):
    pending = [lv for lv in client.get("/api/leaves", params={"status": "PENDING"}, headers=as_priya).json()]
    assert pending
    lv = pending[0]
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": False}, headers=as_ravi).status_code == 422
    assert client.post(f"/api/leaves/{lv['id']}/cancel", headers=as_priya).json()["status"] == "CANCELLED"
    assert client.post(f"/api/leaves/{lv['id']}/cancel", headers=as_priya).status_code == 409


def test_revoke_clears_on_leave_marks(client, as_admin, as_priya):
    approved = client.get("/api/leaves", params={"status": "APPROVED"}, headers=as_priya).json()
    past = min(approved, key=lambda x: x["from_date"])
    before = client.get("/api/attendance/summary/{}".format(past["learner_id"]), headers=as_priya).json()
    r = client.post(f"/api/leaves/{past['id']}/revoke", json={"remarks": "Learner attended after all"},
                    headers=as_admin)
    assert r.status_code == 200
    after = client.get("/api/attendance/summary/{}".format(past["learner_id"]), headers=as_priya).json()
    assert after["on_leave"] < before["on_leave"]
    assert after["unmarked"] > before["unmarked"]


def test_learner_sees_only_self(client, as_priya, as_admin):
    me = client.get("/api/auth/me", headers=as_priya).json()
    # find someone else's learner id via admin leaves list
    others = [lv["learner_id"] for lv in client.get("/api/leaves", headers=as_admin).json()
              if lv["learner_name"] != me["full_name"]]
    assert client.get(f"/api/attendance/summary/{others[0]}", headers=as_priya).status_code == 404
