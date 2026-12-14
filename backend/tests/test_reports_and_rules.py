"""BRD rules end to end through the API, plus reports, exports, dashboards and attendance views.

The formula tests use their own batch and learner so the numbers are exact.
"""
import io
import itertools
import json
from contextlib import contextmanager
from datetime import date, timedelta

import pytest
from openpyxl import load_workbook

from app.services.calendar import academy_today

_n = itertools.count(1)


@contextmanager
def settings(client, as_admin, **values):
    old = client.get("/api/settings", headers=as_admin).json()
    r = client.put("/api/settings", json={"values": {k: str(v) for k, v in values.items()}}, headers=as_admin)
    assert r.status_code == 200, r.text
    try:
        yield
    finally:
        client.put("/api/settings", json={"values": {k: old[k] for k in values}}, headers=as_admin)


@pytest.fixture
def world(client, as_admin):
    """A fresh batch that started 45 days ago, one learner in it, and that learner's login."""
    today = academy_today()
    k = next(_n)
    batch = client.post("/api/batches", headers=as_admin, json={
        "name": f"Rules batch {k}", "course_name": "Rules", "start_date": (today - timedelta(days=45)).isoformat(),
        "end_date": (today + timedelta(days=30)).isoformat()}).json()
    email = f"rules.learner{k}@calibo-test.demo"
    made = client.post("/api/learners", headers=as_admin, json={
        "full_name": f"Rules Learner {k}", "email": email, "batch_id": batch["id"],
        "start_date": batch["start_date"]}).json()
    login = client.post("/api/auth/login", json={"login": email, "password": made["temp_password"]}).json()
    lid = made["learner"]["learner_id"]
    to_date = class_days_to_date(client, as_admin, lid)
    return {"batch": batch, "learner_id": lid, "headers": {"Authorization": f"Bearer {login['access_token']}"},
            "days": [d for d in to_date if d < academy_today()],  # past class days, safe to mark
            "class_days_to_date": to_date}                        # what a summary covers (today included)


def class_days_to_date(client, headers, learner_id):
    today = academy_today()
    months = sorted({(today - timedelta(days=45)).strftime("%Y-%m"), (today - timedelta(days=20)).strftime("%Y-%m"),
                     today.strftime("%Y-%m")})
    days = []
    for m in months:
        cal = client.get(f"/api/attendance/learner/{learner_id}/calendar", params={"month": m}, headers=headers).json()
        days += [date.fromisoformat(d["date"]) for d in cal["days"] if d["is_class_day"] and not d["is_future"]]
    return sorted(set(days))


def mark(client, headers, batch_id, d, learner_id, status, reason=None):
    body = {"batch_id": batch_id, "date": d.isoformat(), "entries": [{"learner_id": learner_id, "status": status}]}
    if reason:
        body["reason"] = reason
    return client.post("/api/attendance/mark", json=body, headers=headers)


def leave(client, w, as_admin, start, end, kind="FULL_DAY"):
    with settings(client, as_admin, past_leave_days_allowed=60):
        r = client.post("/api/leaves", headers=w["headers"], json={
            "leave_type": kind, "from_date": start.isoformat(), "to_date": end.isoformat(),
            "reason": "Medical appointment", **({"half": "FIRST_HALF"} if kind == "HALF_DAY" else {})})
    assert r.status_code == 201, r.text
    d = client.post(f"/api/leaves/{r.json()['id']}/decision", json={"approve": True}, headers=as_admin)
    assert d.status_code == 200, d.text
    return r.json()


def test_brd_90_percent_example_through_the_api(client, as_admin, world):
    """22 class days: 16 present, 2 late, 2 absent, 2 approved leave -> (16+2)/20 = 90%.
    The batch has more class days than that which are not marked; they must not count."""
    w, days = world, world["days"]
    assert len(days) > 22  # so some class days stay unmarked
    marked = days[-22:]
    bid, lid = w["batch"]["id"], w["learner_id"]
    for i, d in enumerate(marked[:20]):
        status = "PRESENT" if i < 16 else "LATE" if i < 18 else "ABSENT"
        assert mark(client, as_admin, bid, d, lid, status).status_code == 200
    leave(client, w, as_admin, marked[20], marked[21])

    s = client.get(f"/api/attendance/summary/{lid}", headers=w["headers"]).json()
    assert (s["present"], s["late"], s["absent"], s["on_leave"]) == (16, 2, 2, 2)
    assert s["unmarked"] == len(w["class_days_to_date"]) - 22 and s["unmarked"] > 0
    assert s["countable_days"] == 20
    assert s["percentage"] == 90.0

    # every other surface shows the same number
    rep = client.get("/api/reports/individual", params={"learner_id": lid}, headers=as_admin).json()
    assert rep["overall"]["percentage"] == 90.0
    home = client.get("/api/dashboard/learner", headers=w["headers"]).json()
    assert home["summary"]["percentage"] == 90.0


def test_half_day_leave_keeps_the_days_status(client, as_admin, world):
    w = world
    d = w["days"][-1]
    mark(client, as_admin, w["batch"]["id"], d, w["learner_id"], "PRESENT")
    before = client.get(f"/api/attendance/summary/{w['learner_id']}", headers=w["headers"]).json()
    leave(client, w, as_admin, d, d, kind="HALF_DAY")
    after = client.get(f"/api/attendance/summary/{w['learner_id']}", headers=w["headers"]).json()
    assert after == before  # still Present, still counted, same %
    roster = client.get("/api/attendance/roster", params={"batch_id": w["batch"]["id"], "date": d.isoformat()},
                        headers=as_admin).json()
    row = next(r for r in roster["rows"] if r["learner_id"] == w["learner_id"])
    assert row["status"] == "PRESENT" and row["half_day_leave"] is True and row["approved_leave_id"] is None
    # the trainer can still change the other half's mark
    assert mark(client, as_admin, w["batch"]["id"], d, w["learner_id"], "LATE", "Came back late").status_code == 200


def test_approved_leave_day_is_locked_until_revoked(client, as_admin, world):
    w = world
    d = w["days"][-2]
    lv = leave(client, w, as_admin, d, d)
    r = mark(client, as_admin, w["batch"]["id"], d, w["learner_id"], "PRESENT", "Was actually here")
    assert r.status_code == 409 and "revoke" in r.json()["detail"]
    client.post(f"/api/leaves/{lv['id']}/revoke", json={"remarks": "Learner attended"}, headers=as_admin)
    assert mark(client, as_admin, w["batch"]["id"], d, w["learner_id"], "PRESENT").status_code == 200


def test_unmarked_day_is_not_absent(client, as_admin, world):
    w = world
    mark(client, as_admin, w["batch"]["id"], w["days"][-1], w["learner_id"], "PRESENT")
    s = client.get(f"/api/attendance/summary/{w['learner_id']}", headers=w["headers"]).json()
    assert s["absent"] == 0 and s["unmarked"] == len(w["class_days_to_date"]) - 1 and s["percentage"] == 100.0


def test_trainer_edit_window_comes_from_settings(client, as_admin, as_ravi):
    bid = next(b["id"] for b in client.get("/api/batches", headers=as_ravi).json() if b["name"] == "DIET Path-1 Batch-1")
    history = client.get("/api/attendance/history", params={"batch_id": bid}, headers=as_ravi).json()["days"]
    past = next(d for d in history if d["date"] < academy_today().isoformat())
    roster = client.get("/api/attendance/roster", params={"batch_id": bid, "date": past["date"]}, headers=as_ravi).json()
    row = next(r for r in roster["rows"] if r["status"] in ("PRESENT", "LATE", "ABSENT"))
    body = {"batch_id": bid, "date": past["date"], "entries": [{"learner_id": row["learner_id"], "status": row["status"]}]}
    with settings(client, as_admin, trainer_correction_window_days=0):
        assert client.post("/api/attendance/mark", json=body, headers=as_ravi).status_code == 403
    with settings(client, as_admin, trainer_correction_window_days=30):
        assert client.post("/api/attendance/mark", json=body, headers=as_ravi).status_code == 200


def test_settings_reject_bad_values_and_old_toggle(client, as_admin, as_ravi):
    assert client.put("/api/settings", json={"values": {"late_grace_minutes": "-5"}}, headers=as_admin).status_code == 422
    assert client.put("/api/settings", json={"values": {"trainer_can_approve_leave": "false"}},
                      headers=as_admin).status_code == 422
    assert client.put("/api/settings", json={"values": {"late_grace_minutes": "10"}}, headers=as_ravi).status_code == 403
    assert "trainer_can_approve_leave" not in client.get("/api/settings", headers=as_admin).json()


def test_roster_shows_late_hint_only(client, as_ravi):
    bid = client.get("/api/batches", headers=as_ravi).json()[0]["id"]
    roster = client.get("/api/attendance/roster", params={"batch_id": bid}, headers=as_ravi).json()
    assert roster["class_start_time"] == "09:30" and roster["late_after"] == "09:45"


# ---------- reports: scope, content, exports ----------

def batch_named(client, headers, name):
    return next(b for b in client.get("/api/batches", headers=headers).json() if b["name"] == name)


def test_report_scope(client, as_ravi, as_admin, as_priya):
    other = batch_named(client, as_admin, "AI Academy Batch-1")
    assert client.get("/api/reports/monthly", params={"batch_id": other["id"]}, headers=as_ravi).status_code == 404
    assert client.get("/api/reports/daily", params={"batch_id": other["id"]}, headers=as_ravi).status_code == 404
    assert client.get("/api/reports/monthly", params={"batch_id": other["id"]}, headers=as_priya).status_code == 403
    me = client.get("/api/auth/me", headers=as_priya).json()["learner_id"]
    someone = next(x["learner_id"] for x in client.get("/api/learners", headers=as_admin).json() if x["learner_id"] != me)
    assert client.get("/api/reports/individual", params={"learner_id": someone}, headers=as_priya).status_code == 404
    assert client.get("/api/reports/individual", params={"learner_id": me}, headers=as_priya).status_code == 200
    names = {r["batch"]["name"] for r in client.get("/api/reports/batch-wise", headers=as_ravi).json()["rows"]}
    assert names == {"DIET Path-1 Batch-1", "DIET Path-2 Batch-1"}


def test_monthly_report_totals_agree_with_learners(client, as_admin):
    b = batch_named(client, as_admin, "DIET Path-2 Batch-2")
    month = (academy_today() - timedelta(days=30)).strftime("%Y-%m")
    rep = client.get("/api/reports/monthly", params={"batch_id": b["id"], "month": month}, headers=as_admin).json()
    assert rep["learners"]
    assert rep["totals"]["attended"] == sum(x["summary"]["attended"] for x in rep["learners"])
    assert rep["totals"]["countable_days"] == sum(x["summary"]["countable_days"] for x in rep["learners"])
    assert all(len(x["days"]) == len(rep["class_days"]) for x in rep["learners"])
    bad = client.get("/api/reports/monthly", params={"batch_id": b["id"], "month": "2026-13"}, headers=as_admin)
    assert bad.status_code == 422


def test_daily_report_counts_add_up(client, as_admin):
    b = batch_named(client, as_admin, "DIET Path-2 Batch-1")
    rep = client.get("/api/reports/daily", params={"batch_id": b["id"], "date": academy_today().isoformat()},
                     headers=as_admin).json()
    assert sum(rep["counts"].values()) == len(rep["rows"])


def test_csv_and_excel_exports(client, as_admin):
    b = batch_named(client, as_admin, "DIET Path-1 Batch-1")
    csv_r = client.get("/api/reports/monthly", params={"batch_id": b["id"], "format": "csv"}, headers=as_admin)
    assert csv_r.status_code == 200 and csv_r.headers["content-type"].startswith("text/csv")
    assert "attachment" in csv_r.headers["content-disposition"]
    assert csv_r.text.lstrip("\ufeff").splitlines()[0].startswith("Code,Learner,Class days")

    x = client.get("/api/reports/monthly", params={"batch_id": b["id"], "format": "xlsx"}, headers=as_admin)
    wb = load_workbook(io.BytesIO(x.content))
    assert [ws.title.split()[0] for ws in wb.worksheets] == ["Summary", "Days"]
    assert wb.worksheets[0]["A1"].value == "Code"

    for path, params in (("/api/reports/daily", {"batch_id": b["id"]}), ("/api/reports/batch-wise", {}),
                         ("/api/reports/individual", {"learner_id": 1})):
        r = client.get(path, params=params | {"format": "xlsx"}, headers=as_admin)
        assert r.status_code == 200 and load_workbook(io.BytesIO(r.content)).worksheets


def test_no_threshold_or_eligibility_anywhere(client, as_admin, as_ravi, as_priya):
    """CLAUDE.md: never a 75% line, a target, or how many classes a learner can miss."""
    me = client.get("/api/auth/me", headers=as_priya).json()["learner_id"]
    bodies = [
        client.get("/api/dashboard/admin", headers=as_admin).text,
        client.get("/api/dashboard/trainer", headers=as_ravi).text,
        client.get("/api/dashboard/learner", headers=as_priya).text,
        client.get("/api/reports/individual", params={"learner_id": me}, headers=as_priya).text,
        client.get("/api/settings", headers=as_priya).text,
    ]
    banned = ("eligib", "threshold", "target", "can_miss", "can miss", "shortage", "75%", "75 %")

    def words(node):
        """Every key and string value: where a threshold would show up as copy or config."""
        if isinstance(node, dict):
            for k, v in node.items():
                yield str(k)
                yield from words(v)
        elif isinstance(node, list):
            for v in node:
                yield from words(v)
        elif isinstance(node, str):
            yield node

    for text in bodies:
        for word in words(json.loads(text)):
            assert not any(b in word.lower() for b in banned), word
    # Settings are configuration, not data: no 75% cut-off may hide there as a number either.
    settings = json.loads(bodies[-1])
    nums = [v for v in settings.values() if isinstance(v, (int, float)) and not isinstance(v, bool)]
    assert 75 not in nums and 0.75 not in nums, settings


# ---------- dashboards and views ----------

def test_dashboards_by_role(client, as_admin, as_ravi, as_priya):
    a = client.get("/api/dashboard/admin", headers=as_admin).json()
    assert {"needs_you", "people", "today", "month", "month_days"} <= set(a)
    assert a["people"]["active_batches"] >= 4
    assert all({"date", "percentage", "attended", "countable_days"} <= set(d) for d in a["month_days"])
    t = client.get("/api/dashboard/trainer", headers=as_ravi).json()
    assert {x["name"] for x in t["today"]} == {"DIET Path-1 Batch-1", "DIET Path-2 Batch-1"}
    assert {"percentage", "attended", "countable_days"} <= set(t["month_all"])
    lrn = client.get("/api/dashboard/learner", headers=as_priya).json()
    assert lrn["batch"]["name"] == "DIET Path-2 Batch-1" and len(lrn["recent"]) == 10
    assert lrn["batch"]["class_start_time"] and lrn["batch"]["trainers"]
    assert lrn["leave_approvers"] in ("trainer", "admin", "both")
    summary = client.get(f"/api/attendance/summary/{lrn['learner_id']}", headers=as_priya).json()
    assert lrn["summary"] == summary
    assert client.get("/api/dashboard/admin", headers=as_ravi).status_code == 403


def test_learner_calendar_shows_extra_class_and_scope(client, as_priya, as_admin):
    me = client.get("/api/auth/me", headers=as_priya).json()["learner_id"]
    today = academy_today()
    sunday = today - timedelta(days=14 + (today.weekday() + 1) % 7)  # seeded make-up class
    cal = client.get(f"/api/attendance/learner/{me}/calendar", params={"month": sunday.strftime("%Y-%m")},
                     headers=as_priya).json()
    day = next(d for d in cal["days"] if d["date"] == sunday.isoformat())
    assert day["is_class_day"] and day["is_extra_class"] and day["holiday_name"] == "Make-up class"
    someone = next(x["learner_id"] for x in client.get("/api/learners", headers=as_admin).json() if x["learner_id"] != me)
    assert client.get(f"/api/attendance/learner/{someone}/calendar", headers=as_priya).status_code == 404


def test_audit_log_is_admin_only_and_records_changes(client, as_admin, as_ravi, world):
    w = world
    d = w["days"][-3]
    mark(client, as_admin, w["batch"]["id"], d, w["learner_id"], "PRESENT")
    mark(client, as_admin, w["batch"]["id"], d, w["learner_id"], "ABSENT", "Left before roll call")
    rows = client.get("/api/attendance/audit", params={"learner_id": w["learner_id"]}, headers=as_admin).json()
    assert rows[0]["old_status"] == "PRESENT" and rows[0]["new_status"] == "ABSENT"
    assert rows[0]["reason"] == "Left before roll call" and rows[0]["source"] == "ADMIN_CORRECTION"
    assert client.get("/api/attendance/audit", headers=as_ravi).status_code == 403
