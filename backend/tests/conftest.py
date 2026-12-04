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
