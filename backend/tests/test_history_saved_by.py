"""Trainer history rows say who last saved each roll call, when, and how many edit days are left."""

def test_history_days_carry_saver_and_days_left(client, as_ravi):
    batch_id = client.get("/api/attendance/my-batches", headers=as_ravi).json()[0]["id"]
    days = client.get("/api/attendance/history", params={"batch_id": batch_id}, headers=as_ravi).json()["days"]
    marked = [d for d in days if d["marked"] > d["on_leave"]]
    assert marked and all(d["saved_at"] and d["saved_by_name"] for d in marked)
    for d in days:
        assert d["edit_days_left"] >= 0
        if not d["trainer_can_edit"]:
            assert d["edit_days_left"] == 0
    unmarked = [d for d in days if d["marked"] == 0]
    assert all(d["saved_at"] is None and d["saved_by_name"] is None for d in unmarked)
