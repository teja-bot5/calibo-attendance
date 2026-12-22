"""Half-day leave records which half of the day it covers (FIRST_HALF / SECOND_HALF); full day has none."""
from tests.conftest import apply_leave


def _first_class_day(client, headers, days_ahead):
    lv = apply_leave(client, headers, days_ahead)  # finds a class day for us, then we free it again
    client.post(f"/api/leaves/{lv['id']}/cancel", headers=headers)
    return lv["from_date"]


def test_half_day_leave_keeps_its_half(client, as_priya):
    d = _first_class_day(client, as_priya, 70)
    r = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "HALF_DAY", "half": "SECOND_HALF", "from_date": d, "to_date": d, "reason": "Dentist in the afternoon"})
    assert r.status_code == 201, r.text
    assert r.json()["half"] == "SECOND_HALF"
    listed = client.get("/api/leaves", headers=as_priya).json()
    assert next(x for x in listed if x["id"] == r.json()["id"])["half"] == "SECOND_HALF"


def test_half_day_needs_a_half(client, as_priya):
    d = _first_class_day(client, as_priya, 75)
    r = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "HALF_DAY", "from_date": d, "to_date": d, "reason": "Dentist in the afternoon"})
    assert r.status_code == 422
    assert "half" in r.json()["detail"].lower()


def test_full_day_has_no_half(client, as_priya):
    d = _first_class_day(client, as_priya, 80)
    bad = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "FULL_DAY", "half": "FIRST_HALF", "from_date": d, "to_date": d, "reason": "Family function"})
    assert bad.status_code == 422
    ok = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "FULL_DAY", "from_date": d, "to_date": d, "reason": "Family function"})
    assert ok.status_code == 201 and ok.json()["half"] is None


def test_unknown_half_is_rejected(client, as_priya):
    d = _first_class_day(client, as_priya, 85)
    r = client.post("/api/leaves", headers=as_priya, json={
        "leave_type": "HALF_DAY", "half": "MORNING", "from_date": d, "to_date": d, "reason": "Dentist visit"})
    assert r.status_code == 422


def test_leave_reports_class_days(client, as_priya):
    """A leave's length is counted in the batch's class days, not calendar days."""
    lv = apply_leave(client, as_priya, 60, length=3)
    listed = client.get("/api/leaves", headers=as_priya).json()
    row = next(x for x in listed if x["id"] == lv["id"])
    assert row["class_day_count"] is not None and 1 <= row["class_day_count"] <= 3
    client.post(f"/api/leaves/{lv['id']}/cancel", headers=as_priya)
