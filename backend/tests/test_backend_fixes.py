"""Backdated leave window, class start time, clearing a mobile, reset-request link, class-day-only
attendance, nudge without trainers, document links, export formula escaping, sign-in rate limits,
token invalidation on password change, login_tried, and the migration on a fresh SQLite."""
import csv
import io
import itertools
import os
import re
import subprocess
import sys
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path

import pytest
from openpyxl import load_workbook
from sqlalchemy import inspect, select

import seed
from app.core import rate_limit
from app.db import SessionLocal
from app.models import Attendance, AttendanceStatus, Batch
from app.services import attendance_service, export_service, mailer
from app.services.calendar import academy_today, working_dates
from app.services.settings_service import DEFAULTS
from tests.conftest import apply_leave
from tests.test_admin_management import make_batch, make_learner

_n = itertools.count(1)
ALL_WEEK = [0, 1, 2, 3, 4, 5, 6]


def _email(tag):
    return f"fix.{tag}{next(_n)}@calibo-test.demo"


def _login(client, email, password):
    r = client.post("/api/auth/login", json={"login": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _learner_in(client, as_admin, batch, tag="learner"):
    email = _email(tag)
    made = make_learner(client, as_admin, batch, email)
    return made, _login(client, email, made["temp_password"])


@contextmanager
def _rule(client, as_admin, **values):
    old = client.get("/api/settings", headers=as_admin).json()
    r = client.patch("/api/settings", json={k: str(v) for k, v in values.items()}, headers=as_admin)
    assert r.status_code == 200, r.text
    try:
        yield
    finally:
        client.patch("/api/settings", json={k: old[k] for k in values}, headers=as_admin)


def _leave(client, headers, start, end=None, **extra):
    return client.post("/api/leaves", headers=headers, json={
        "leave_type": "FULL_DAY", "from_date": start.isoformat(), "to_date": (end or start).isoformat(),
        "reason": "Family function at home"} | extra)


# ---------- 1. backdated leave ----------

def test_past_leave_default_and_seed_are_zero(client, as_admin):
    assert DEFAULTS["past_leave_days_allowed"] == "0"
    assert client.get("/api/settings", headers=as_admin).json()["past_leave_days_allowed"] == "0"


def test_past_leave_window_zero_allows_today_only(client, as_admin):
    batch = make_batch(client, as_admin, weekdays=ALL_WEEK)  # every day is a class day
    _, learner = _learner_in(client, as_admin, batch)
    today = academy_today()
    # Today must be a class day even when the run lands on an academy holiday (Christmas): a
    # batch-level extra class day wins over an academy-wide holiday.
    extra = client.post("/api/holidays", headers=as_admin, json={
        "date": today.isoformat(), "name": "Test class day", "batch_id": batch["id"],
        "kind": "EXTRA_CLASS", "confirm": True})
    assert extra.status_code == 201, extra.text
    try:
        with _rule(client, as_admin, past_leave_days_allowed=0):
            r = _leave(client, learner, today - timedelta(days=1))
            assert r.status_code == 422
            assert r.json()["detail"] == "Leave can't start in the past. Pick today or a later date."
            assert _leave(client, learner, today).status_code == 201
    finally:
        client.delete(f"/api/holidays/{extra.json()['id']}", headers=as_admin)


def test_past_leave_window_two_days(client, as_admin):
    batch = make_batch(client, as_admin, weekdays=ALL_WEEK)
    _, learner = _learner_in(client, as_admin, batch)
    today = academy_today()
    with _rule(client, as_admin, past_leave_days_allowed=2):
        r = _leave(client, learner, today - timedelta(days=3))
        assert r.status_code == 422
        earliest = today - timedelta(days=2)
        assert r.json()["detail"] == (f"Leave can start at most 2 day(s) back, so the earliest start date is "
                                      f"{earliest:%d %b %Y}.")
        # the preview explains the same problem before submitting
        p = client.post("/api/leaves/preview", headers=learner, json={
            "leave_type": "FULL_DAY", "from_date": (today - timedelta(days=3)).isoformat(),
            "to_date": (today - timedelta(days=3)).isoformat()}).json()
        assert p["ok"] is False and p["problem"] == r.json()["detail"]
        assert _leave(client, learner, earliest).status_code == 201


# ---------- 3. class_start_time ----------

@pytest.mark.parametrize("sent,stored", [("10:15", "10:15"), ("9:05", "09:05"), ("08:45:00", "08:45")])
def test_patch_batch_class_start_time_is_hhmm(client, as_admin, sent, stored):
    b = make_batch(client, as_admin)
    r = client.patch(f"/api/batches/{b['id']}", json={"class_start_time": sent}, headers=as_admin)
    assert r.status_code == 200, r.text
    assert r.json()["class_start_time"] == stored
    assert client.get(f"/api/batches/{b['id']}", headers=as_admin).json()["class_start_time"] == stored


@pytest.mark.parametrize("bad", ["25:00", "10:60", "1015", "ten", ""])
def test_patch_batch_class_start_time_rejects_bad_times(client, as_admin, bad):
    b = make_batch(client, as_admin)
    assert client.patch(f"/api/batches/{b['id']}", json={"class_start_time": bad}, headers=as_admin).status_code == 422


def test_every_batch_returns_hhmm(client, as_admin):
    for b in client.get("/api/batches", headers=as_admin).json():
        assert re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", b["class_start_time"]), b


# ---------- 4. clear a mobile ----------

def test_null_mobile_clears_it_other_nulls_change_nothing(client, as_admin):
    b = make_batch(client, as_admin)
    made, _ = _learner_in(client, as_admin, b)
    lid = made["learner"]["learner_id"]
    r = client.patch(f"/api/learners/{lid}", json={"mobile": "9876543210"}, headers=as_admin)
    assert r.json()["mobile"] == "9876543210"
    r = client.patch(f"/api/learners/{lid}", json={"mobile": None, "full_name": None}, headers=as_admin)
    assert r.status_code == 200 and r.json()["mobile"] is None
    assert r.json()["full_name"] == "Test Learner"
    client.patch(f"/api/learners/{lid}", json={"mobile": "9876543210"}, headers=as_admin)
    assert client.patch(f"/api/learners/{lid}", json={"mobile": ""}, headers=as_admin).json()["mobile"] is None


def test_null_mobile_clears_trainer_mobile(client, as_admin):
    t = client.post("/api/trainers", headers=as_admin, json={
        "full_name": "Mobile Trainer", "email": _email("trainer"), "mobile": "9123456780"}).json()["trainer"]
    r = client.patch(f"/api/trainers/{t['trainer_id']}", json={"mobile": None}, headers=as_admin)
    assert r.status_code == 200 and r.json()["mobile"] is None


# ---------- 5 + 12. password-reset request: link, type filter, login_tried ----------

def test_reset_request_links_to_filtered_requests_and_has_login_tried(client, as_admin, as_ravi):
    b = make_batch(client, as_admin)
    made, _ = _learner_in(client, as_admin, b, "reset")
    email = made["learner"]["email"]
    client.post("/api/auth/request-admin-reset", json={"login": email, "note": "Lost my phone"})
    note = next(n for n in client.get("/api/notifications", headers=as_admin).json()
                if n["kind"] == "PASSWORD_RESET_REQUESTED" and made["learner"]["full_name"] in n["title"])
    assert note["link"] == "/admin/requests?type=PASSWORD_RESET"

    rows = client.get("/api/requests", params={"type": "PASSWORD_RESET"}, headers=as_admin).json()
    assert rows and {r["type"] for r in rows} == {"PASSWORD_RESET"}
    mine = next(r for r in rows if r["target_user_email"] == email)
    assert mine["login_tried"] == email
    # login_tried is in every row (None where it doesn't apply), and in the resolve reply too
    client.post("/api/requests/old-day-mark", headers=as_ravi, json={
        "batch_id": client.get("/api/batches", headers=as_ravi).json()[0]["id"],
        "date": (academy_today() - timedelta(days=20)).isoformat(), "note": "Marked the wrong learner"})
    every = client.get("/api/requests", headers=as_admin).json()
    assert all("login_tried" in r for r in every)
    assert all(r["login_tried"] is None for r in every if r["type"] == "OLD_DAY_MARK")
    done = client.post(f"/api/requests/{mine['id']}/resolve", json={}, headers=as_admin).json()
    assert done["login_tried"] == email and done["temp_password"]


# ---------- 6. only scheduled class days count ----------

def test_seeded_attendance_only_on_scheduled_class_days():
    with SessionLocal() as db:
        for b in db.scalars(select(Batch).where(Batch.name.in_([n for n, *_ in _seed_batches()]))):
            class_days = working_dates(db, b, b.start_date, b.end_date)
            rows = db.scalars(select(Attendance).where(Attendance.batch_id == b.id)).all()
            assert rows, b.name
            assert all(r.date in class_days for r in rows), b.name
            assert not any(r.date.weekday() in (1, 3) for r in rows), b.name  # never Tue/Thu


def _seed_batches():
    return [("DIET Path-1 Batch-1", "0,2,4,5"), ("DIET Path-2 Batch-1", "0,2,4,5"),
            ("DIET Path-2 Batch-2", "0,2,4"), ("AI Academy Batch-1", "0,2,4")]


def test_seed_batches_and_schedules(client, as_admin):
    batches = {b["name"]: b for b in client.get("/api/batches", headers=as_admin).json()}
    for name, weekdays in _seed_batches():
        b = batches[name]
        assert b["status"] == "ACTIVE" and b["class_start_time"] == "09:30"
        assert b["weekdays_today"] == [int(x) for x in weekdays.split(",")]


def test_non_class_day_never_counts_as_absent(client, as_admin):
    """A Mon/Wed/Fri batch: a stray Absent row on a Saturday or Tuesday is not a class day, so it never
    counts. % = (Present + Late) / (Present + Late + Absent) over class days only."""
    b = make_batch(client, as_admin, days_back=21, weekdays=[0, 2, 4])
    made, _ = _learner_in(client, as_admin, b)
    lid = made["learner"]["learner_id"]
    today = academy_today()
    with SessionLocal() as db:
        batch = db.get(Batch, b["id"])
        start = date.fromisoformat(b["start_date"])
        days = sorted(working_dates(db, batch, start, today - timedelta(days=1)))
        assert days and all(d.weekday() in (0, 2, 4) for d in days)
        for i, d in enumerate(days):  # class days: alternate Present / Late, one Absent
            status = AttendanceStatus.ABSENT if i == 0 else AttendanceStatus.PRESENT if i % 2 else AttendanceStatus.LATE
            db.add(Attendance(learner_id=lid, batch_id=batch.id, date=d, status=status))
        strays = [d for d in (start + timedelta(days=k) for k in range((today - start).days))
                  if d.weekday() in (1, 3, 5, 6)]
        for d in strays:  # rows that must not exist, e.g. left over from an old schedule
            db.add(Attendance(learner_id=lid, batch_id=batch.id, date=d, status=AttendanceStatus.ABSENT))
        db.commit()
        yesterday = today - timedelta(days=1)  # today may be a class day that isn't marked yet
        s = attendance_service.learner_summary(db, lid, batch.id, start, yesterday)
    assert s.working_days == len(days)
    assert s.absent == 1 and s.present + s.late == len(days) - 1
    assert s.percentage == round((len(days) - 1) / len(days) * 100, 2)
    api = client.get(f"/api/attendance/summary/{lid}", params={"batch_id": b["id"], "end": yesterday.isoformat()},
                     headers=as_admin)
    assert api.status_code == 200  # same numbers through the API
    assert api.json()["absent"] == 1 and api.json()["working_days"] == len(days)
    assert api.json()["percentage"] == s.percentage


def test_saturday_cannot_be_marked_for_a_mwf_batch(client, as_admin):
    b = make_batch(client, as_admin, days_back=21, weekdays=[0, 2, 4])
    _learner_in(client, as_admin, b)
    today = academy_today()
    saturday = today - timedelta(days=(today.weekday() - 5) % 7 or 7)
    roster = client.get("/api/attendance/roster", params={"batch_id": b["id"], "date": saturday.isoformat()},
                        headers=as_admin).json()
    assert roster["is_working_day"] is False


# ---------- 7. nudge without trainers ----------

def test_nudge_batch_without_trainer(client, as_admin):
    today = academy_today()
    b = make_batch(client, as_admin, days_back=5)  # created with no trainer
    client.post("/api/holidays", headers=as_admin, json={
        "date": today.isoformat(), "name": "Class today", "batch_id": b["id"], "kind": "EXTRA_CLASS"})
    _learner_in(client, as_admin, b)
    r = client.post(f"/api/batches/{b['id']}/nudge", headers=as_admin)
    assert r.status_code == 200, r.text
    assert r.json()["notified"] == 0 and r.json()["reason"] == "no_trainer"


# ---------- 8. document_url ----------

@pytest.mark.parametrize("bad", ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,<b>x</b>",
                                 "file:///etc/passwd", "ftp://files.example.com/a.pdf", "www.example.com/a.pdf",
                                 "https://", "https://exa mple.com/a.pdf"])
def test_document_url_must_be_http(client, as_priya, bad):
    start = academy_today() + timedelta(days=70)
    r = _leave(client, as_priya, start, document_url=bad)
    assert r.status_code == 422, r.text


def test_document_url_http_and_empty_are_accepted(client, as_priya):
    lv = apply_leave(client, as_priya, 72)
    assert lv["document_url"] is None
    start = date.fromisoformat(lv["to_date"]) + timedelta(days=4)
    for _ in range(10):
        r = _leave(client, as_priya, start, document_url="  https://drive.example.com/note.pdf  ")
        if r.status_code == 201:
            break
        start += timedelta(days=1)
    assert r.status_code == 201 and r.json()["document_url"] == "https://drive.example.com/note.pdf"
    start += timedelta(days=7)
    for _ in range(10):
        r = _leave(client, as_priya, start, document_url="")
        if r.status_code == 201:
            break
        start += timedelta(days=1)
    assert r.status_code == 201 and r.json()["document_url"] is None


# ---------- 9. export formula escaping ----------

DANGEROUS = ["=1+1", "+91 98480", "-2+3", "@SUM(A1)", "\t=1", "\r=1"]


def test_csv_and_xlsx_escape_formula_cells():
    sheet = ("S", ["=Header", "Name"], [[v, "plain"] for v in DANGEROUS] + [[5, -3]])
    rows = list(csv.reader(io.StringIO(export_service.to_csv(sheet).decode("utf-8-sig"), newline="")))
    assert rows[0] == ["'=Header", "Name"]
    assert [r[0] for r in rows[1:-1]] == ["'" + v for v in DANGEROUS]
    assert rows[-1] == ["5", "-3"]  # numbers are numbers, not text: left alone
    ws = load_workbook(io.BytesIO(export_service.to_xlsx([sheet]))).active
    assert ws["A1"].value == "'=Header"
    # (openpyxl reads a stored \r back as \n, so compare the leading quote and the rest separately)
    cells = [ws.cell(row=i + 2, column=1).value for i in range(len(DANGEROUS))]
    assert all(c.startswith("'") for c in cells)
    assert [c[1:].replace("\n", "\r") if v.startswith("\r") else c[1:] for c, v in zip(cells, DANGEROUS)] == DANGEROUS
    assert all(ws.cell(row=i + 2, column=1).data_type == "s" for i in range(len(DANGEROUS)))


def test_report_export_escapes_a_formula_name(client, as_admin):
    b = make_batch(client, as_admin, weekdays=ALL_WEEK)
    r = client.post("/api/learners", headers=as_admin, json={
        "full_name": "=HYPERLINK(\"http://x\")", "email": _email("formula"), "batch_id": b["id"],
        "start_date": b["start_date"]})
    assert r.status_code == 201, r.text
    month = academy_today().strftime("%Y-%m")
    csv_text = client.get("/api/reports/monthly", params={"batch_id": b["id"], "month": month, "format": "csv"},
                          headers=as_admin).content.decode("utf-8-sig")
    names = [row[1] for row in csv.reader(io.StringIO(csv_text))][1:]
    assert "'=HYPERLINK(\"http://x\")" in names
    assert not any(n.startswith("=") for n in names)


# ---------- 10. sign-in rate limits ----------

# Unknown accounts on purpose: the limit applies whether or not the account exists, and real ones
# would leave password-reset requests behind for other tests to trip over.
GHOST, OTHER_GHOST = "ghost.ratelimit@calibo-test.demo", "other.ratelimit@calibo-test.demo"


@pytest.mark.parametrize("path,body", [
    ("/api/auth/login", {"login": GHOST, "password": "wrong-password"}),
    ("/api/auth/forgot-password", {"email": GHOST}),
    ("/api/auth/request-admin-reset", {"login": GHOST}),
])
def test_auth_endpoints_rate_limited(client, path, body):
    codes = [client.post(path, json=body).status_code for _ in range(rate_limit.LIMIT)]
    assert 429 not in codes
    r = client.post(path, json=body)
    assert r.status_code == 429
    assert r.json()["detail"] == "Too many attempts. Please wait a minute and try again."
    assert 1 <= int(r.headers["Retry-After"]) <= 60
    # a different account from the same IP is counted separately
    other = {k: (OTHER_GHOST if k in ("login", "email") else v) for k, v in body.items()}
    assert client.post(path, json=other).status_code != 429


def test_rate_limit_is_case_insensitive_and_window_slides():
    class Req:
        client = type("C", (), {"host": "10.0.0.9"})()

    for i in range(rate_limit.LIMIT):
        rate_limit.check(Req, "login", "Priya@Calibo.demo" if i % 2 else "priya@calibo.demo", now=100.0 + i)
    with pytest.raises(Exception) as e:
        rate_limit.check(Req, "login", "PRIYA@calibo.demo", now=105.0)
    assert e.value.status_code == 429
    rate_limit.check(Req, "login", "priya@calibo.demo", now=100.0 + rate_limit.WINDOW_SECONDS)  # oldest expired
    rate_limit.check(Req, "forgot-password", "priya@calibo.demo", now=105.0)  # other endpoint: own count


def test_correct_password_still_works_after_a_few_typos(client):
    for _ in range(3):
        client.post("/api/auth/login", json={"login": "priya@calibo.demo", "password": "nope"})
    assert client.post("/api/auth/login", json={"login": "priya@calibo.demo",
                                                "password": seed.PASSWORD}).status_code == 200


# ---------- 11. tokens issued before a password change are refused ----------

def _fresh_user(client, as_admin):
    b = make_batch(client, as_admin)
    made, headers = _learner_in(client, as_admin, b, "jwt")
    return made["learner"]["email"], made["temp_password"], headers


def test_change_password_signs_out_older_tokens(client, as_admin):
    email, temp, old = _fresh_user(client, as_admin)
    other_device = _login(client, email, temp)
    r = client.post("/api/auth/change-password", headers=old,
                    json={"current_password": temp, "new_password": "NewPass@123"})
    assert r.status_code == 200, r.text
    new = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert r.json()["user"]["must_change_password"] is False
    for stale in (old, other_device):
        me = client.get("/api/auth/me", headers=stale)
        assert me.status_code == 401 and me.json()["detail"] == "Your password was changed. Please log in again."
    assert client.get("/api/auth/me", headers=new).status_code == 200
    assert client.get("/api/auth/me", headers=_login(client, email, "NewPass@123")).status_code == 200


def test_change_password_errors_unchanged(client, as_admin):
    _, temp, headers = _fresh_user(client, as_admin)
    wrong = client.post("/api/auth/change-password", headers=headers,
                        json={"current_password": "not-it-at-all", "new_password": "NewPass@123"})
    assert wrong.status_code == 400 and wrong.json()["detail"] == "Current password is wrong"
    same = client.post("/api/auth/change-password", headers=headers,
                       json={"current_password": temp, "new_password": temp})
    assert same.status_code == 400
    assert client.get("/api/auth/me", headers=headers).status_code == 200  # nothing changed, still signed in


def test_email_reset_signs_out_older_tokens(client, as_admin, monkeypatch):
    sent = []
    monkeypatch.setattr(mailer, "send_email", lambda to, subject, body: sent.append(body))
    email, _, old = _fresh_user(client, as_admin)
    client.post("/api/auth/forgot-password", json={"email": email})
    token = re.search(r"token=([\w-]+)", sent[-1]).group(1)
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "Reset@1234"}).status_code == 204
    assert client.get("/api/auth/me", headers=old).status_code == 401
    assert client.get("/api/auth/me", headers=_login(client, email, "Reset@1234")).status_code == 200


def test_admin_reset_signs_out_older_tokens(client, as_admin):
    email, _, old = _fresh_user(client, as_admin)
    client.post("/api/auth/request-admin-reset", json={"login": email})
    req = next(r for r in client.get("/api/requests", params={"type": "PASSWORD_RESET", "status": "PENDING"},
                                     headers=as_admin).json() if r["target_user_email"] == email)
    temp = client.post(f"/api/requests/{req['id']}/resolve", json={}, headers=as_admin).json()["temp_password"]
    assert client.get("/api/auth/me", headers=old).status_code == 401
    assert client.get("/api/auth/me", headers=_login(client, email, temp)).status_code == 200


def test_users_who_never_changed_password_keep_their_tokens(client, as_priya):
    assert client.get("/api/auth/me", headers=as_priya).status_code == 200


# ---------- migrations ----------

def test_alembic_upgrade_head_on_fresh_sqlite(tmp_path):
    backend = Path(__file__).resolve().parents[1]
    env = os.environ | {"DATABASE_URL": f"sqlite:///{(tmp_path / 'fresh.db').as_posix()}"}
    for args in (["upgrade", "head"], ["downgrade", "-1"], ["upgrade", "head"]):
        done = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=backend, env=env,
                              capture_output=True, text=True, timeout=120)
        assert done.returncode == 0, done.stderr
    from sqlalchemy import create_engine
    eng = create_engine(env["DATABASE_URL"])
    cols = {c["name"]: c for c in inspect(eng).get_columns("users")}
    eng.dispose()
    assert "password_changed_at" in cols and cols["password_changed_at"]["nullable"] is True


# ---------- joining date ----------

def _audit_rows(client, as_admin, learner_id):
    return client.get("/api/attendance/audit", params={"learner_id": learner_id}, headers=as_admin).json()


def test_patch_joining_date_moves_current_batch_start_and_is_audited(client, as_admin):
    b = make_batch(client, as_admin, days_back=30)
    made, _ = _learner_in(client, as_admin, b)
    lid = made["learner"]["learner_id"]
    new = date.fromisoformat(b["start_date"]) + timedelta(days=3)
    r = client.patch(f"/api/learners/{lid}", json={"joining_date": new.isoformat()}, headers=as_admin)
    assert r.status_code == 200, r.text
    assert r.json()["joining_date"] == new.isoformat()
    current = [h for h in r.json()["history"] if h["end_date"] is None]
    assert current == [{"batch_id": b["id"], "batch_name": b["name"], "start_date": new.isoformat(), "end_date": None}]
    audit = [a for a in _audit_rows(client, as_admin, lid) if a["source"] == "JOINING_DATE"]
    assert len(audit) == 1 and audit[0]["date"] == new.isoformat()
    assert audit[0]["changed_by_name"] == "Academy Admin" and f"to {new:%d %b %Y}" in audit[0]["reason"]
    # the roster no longer expects them before the new date
    before = new - timedelta(days=1)
    roster = client.get("/api/attendance/roster", params={"batch_id": b["id"], "date": before.isoformat()},
                        headers=as_admin).json()
    assert lid not in [row["learner_id"] for row in roster.get("rows", [])]


def test_joining_date_validation(client, as_admin):
    today = academy_today()
    b = make_batch(client, as_admin, days_back=30)
    made, _ = _learner_in(client, as_admin, b)
    lid = made["learner"]["learner_id"]
    future = client.patch(f"/api/learners/{lid}", json={"joining_date": (today + timedelta(days=1)).isoformat()},
                          headers=as_admin)
    assert future.status_code == 422 and future.json()["detail"] == "The joining date can't be in the future"
    assert client.patch(f"/api/learners/{lid}", json={"joining_date": "16-12-2026"}, headers=as_admin).status_code == 422
    # a bad joining date saves nothing else from the same request
    r = client.patch(f"/api/learners/{lid}", headers=as_admin,
                     json={"full_name": "Changed Name", "joining_date": (today + timedelta(days=5)).isoformat()})
    assert r.status_code == 422
    assert client.get(f"/api/learners/{lid}", headers=as_admin).json()["full_name"] == "Test Learner"

    ended = make_batch(client, as_admin, days_back=40, end_date=(today - timedelta(days=5)).isoformat())
    made2, _ = _learner_in(client, as_admin, ended)
    r = client.patch(f"/api/learners/{made2['learner']['learner_id']}",
                     json={"joining_date": (today - timedelta(days=2)).isoformat()}, headers=as_admin)
    assert r.status_code == 422
    assert r.json()["detail"] == f"The joining date can't be after the batch ends ({today - timedelta(days=5):%d %b %Y})"
    assert not [a for a in _audit_rows(client, as_admin, lid) if a["source"] == "JOINING_DATE"]


def test_joining_date_cannot_strand_existing_marks(client, as_admin):
    b = make_batch(client, as_admin, days_back=30, weekdays=ALL_WEEK)
    made, _ = _learner_in(client, as_admin, b)
    lid = made["learner"]["learner_id"]
    start = date.fromisoformat(b["start_date"])
    with SessionLocal() as db:
        db.add(Attendance(learner_id=lid, batch_id=b["id"], date=start + timedelta(days=1),
                          status=AttendanceStatus.PRESENT))
        db.commit()
    r = client.patch(f"/api/learners/{lid}", json={"joining_date": (start + timedelta(days=5)).isoformat()},
                     headers=as_admin)
    assert r.status_code == 422 and r.json()["details"] == {"marks": 1}
    # moving it earlier (or keeping the mark inside) is fine
    ok = client.patch(f"/api/learners/{lid}", json={"joining_date": (start + timedelta(days=1)).isoformat()},
                      headers=as_admin)
    assert ok.status_code == 200 and ok.json()["joining_date"] == (start + timedelta(days=1)).isoformat()


# ---------- trainer chart: last 30 days ----------

def test_trainer_dashboard_month_days_last_30_days(client, as_ravi, as_admin):
    today = academy_today()
    d = client.get("/api/dashboard/trainer", headers=as_ravi).json()
    rows = d["month_days"]
    assert rows
    dates = [date.fromisoformat(r["date"]) for r in rows]
    assert dates == sorted(dates) and len(set(dates)) == len(dates)
    assert all(today - timedelta(days=29) <= x <= today for x in dates)
    assert min(dates) <= today - timedelta(days=20)  # a 30-day window, not just this calendar month
    ravi_ids = {b["id"] for b in client.get("/api/batches", headers=as_ravi).json()}
    with SessionLocal() as db:
        ravi_batches = [db.get(Batch, i) for i in ravi_ids]
        class_days = set().union(*(working_dates(db, b, today - timedelta(days=29), today) for b in ravi_batches))
        assert set(dates) <= class_days  # class days only: never a Tuesday/Thursday off day
        # the numbers for one day match the attendance rules computed directly
        last = rows[-2] if len(rows) > 1 else rows[-1]  # a fully past day
        day = date.fromisoformat(last["date"])
        p = l = a = on = 0
        for b in ravi_batches:
            for period in attendance_service.batch_period(db, b, day, day):
                if day not in period.class_days or day in period.pending_days:
                    continue
                st = period.statuses.get(day)
                p += st == AttendanceStatus.PRESENT
                l += st == AttendanceStatus.LATE
                a += st == AttendanceStatus.ABSENT
                on += st == AttendanceStatus.ON_LEAVE
    assert last["counts"] == {"present": p, "late": l, "absent": a, "on_leave": on}
    assert last["pct"] == last["percentage"] == (round((p + l) / (p + l + a) * 100, 2) if p + l + a else None)
    for r in rows:  # same row shape as the admin chart
        assert {"date", "pct", "percentage", "counts", "present", "late", "absent", "on_leave", "attended",
                "countable_days"} <= set(r)
    admin_rows = client.get("/api/dashboard/admin", headers=as_admin).json()["month_days"]
    assert admin_rows and set(admin_rows[0]) == set(rows[0])
