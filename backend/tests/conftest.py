"""API tests run against a throwaway SQLite DB filled by seed.py (fast, realistic data)."""
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import seed  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def seeded():
    seed.main(reset=True)


@pytest.fixture(autouse=True)
def _fresh_rate_limits():
    """Every test logs in a few times; start each one with empty sign-in rate-limit counters."""
    from app.core import rate_limit

    rate_limit.reset()
    yield
    rate_limit.reset()


@pytest.fixture
def client():
    return TestClient(app)


def login(client, email):
    r = client.post("/api/auth/login", json={"login": email, "password": seed.PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def as_admin(client):
    return login(client, "admin@calibo.demo")


@pytest.fixture
def as_ravi(client):
    return login(client, "ravi.trainer@calibo.demo")


@pytest.fixture
def as_anita(client):
    return login(client, "anita.trainer@calibo.demo")


@pytest.fixture
def as_priya(client):
    return login(client, "priya@calibo.demo")


@pytest.fixture
def as_kiran(client):
    return login(client, "kiran.trainer@calibo.demo")


def apply_leave(client, headers, days_ahead, length=1, leave_type="FULL_DAY", reason="Family function at home"):
    """Apply a leave starting on the first class day on/after today + days_ahead. Returns the leave JSON."""
    from datetime import timedelta

    from app.services.calendar import academy_today

    start = academy_today() + timedelta(days=days_ahead)
    for _ in range(10):
        end = start + timedelta(days=length - 1)
        r = client.post("/api/leaves", headers=headers, json={
            "leave_type": leave_type, "from_date": start.isoformat(), "to_date": end.isoformat(), "reason": reason})
        if r.status_code == 201:
            return r.json()
        # Skip non-class days, and days another test already holds a leave on (which day is free depends on today's date)
        assert (r.status_code == 422 and "non-working" in r.text) or (r.status_code == 409 and "already have" in r.text), r.text
        start += timedelta(days=1)
    raise AssertionError("no class day found to apply leave")


@pytest.fixture
def approvers(client, as_admin):
    """set_mode("trainer" | "admin" | "both") stores the leave_approvers setting (PATCH /api/settings).
    The value from before the test is put back afterwards."""
    before = client.get("/api/settings", headers=as_admin).json()["leave_approvers"]

    def set_mode(mode):
        r = client.patch("/api/settings", json={"leave_approvers": mode}, headers=as_admin)
        assert r.status_code == 200 and r.json()["leave_approvers"] == mode, r.text

    yield set_mode
    client.patch("/api/settings", json={"leave_approvers": before}, headers=as_admin)
