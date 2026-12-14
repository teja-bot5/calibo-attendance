"""Roster rows say who last saved them and when (the roll-call conflict sheet names the co-trainer)."""
from app.services.calendar import academy_today
from datetime import timedelta


def _class_day_with_marks(client, headers, batch_id):
    d = academy_today()
    for _ in range(14):
        r = client.get("/api/attendance/roster", params={"batch_id": batch_id, "date": d.isoformat()}, headers=headers).json()
        if r["is_working_day"] and r["already_submitted"]:
            return r
        d -= timedelta(days=1)
    raise AssertionError("no marked class day in the last two weeks")


def test_roster_rows_carry_saved_by(client, as_ravi):
    batch_id = client.get("/api/attendance/my-batches", headers=as_ravi).json()[0]["id"]
    roster = _class_day_with_marks(client, as_ravi, batch_id)
    marked = [r for r in roster["rows"] if r["status"] and not r["approved_leave_id"]]
    assert marked and all(r["saved_at"] and r["saved_by_name"] for r in marked)
    row = marked[0]
    new = "LATE" if row["status"] != "LATE" else "PRESENT"
    res = client.post("/api/attendance/mark", json={"batch_id": batch_id, "date": roster["date"],
                                                     "entries": [{"learner_id": row["learner_id"], "status": new}]},
                      headers=as_ravi)
    if res.status_code == 200:  # still inside Ravi's edit window
        after = client.get("/api/attendance/roster", params={"batch_id": batch_id, "date": roster["date"]},
                           headers=as_ravi).json()
        again = next(r for r in after["rows"] if r["learner_id"] == row["learner_id"])
        me = client.get("/api/auth/me", headers=as_ravi).json()["full_name"]
        assert again["status"] == new and again["saved_by_name"] == me
