"""leave_approvers lives in the settings table: GET/PATCH /api/settings (admin writes).
The LEAVE_APPROVERS env var is only the default used while nothing is stored."""
import pytest

from app.core.config import get_settings
from app.db import SessionLocal
from app.models import AppSetting
from tests.conftest import apply_leave


@pytest.mark.parametrize("mode", ["trainer", "admin", "both"])
def test_patch_stores_and_get_returns_leave_approvers(client, as_admin, as_priya, approvers, mode):
    approvers(mode)
    assert client.get("/api/settings", headers=as_admin).json()["leave_approvers"] == mode
    # everyone can read the rules; the learner dashboard says who decides
    assert client.get("/api/settings", headers=as_priya).json()["leave_approvers"] == mode
    assert client.get("/api/dashboard/learner", headers=as_priya).json()["leave_approvers"] == mode


def test_patch_returns_every_rule_and_put_still_works(client, as_admin, approvers):
    approvers("both")
    r = client.patch("/api/settings", json={"leave_approvers": "admin"}, headers=as_admin)
    assert r.status_code == 200
    assert set(r.json()) == {"trainer_correction_window_days", "past_leave_days_allowed", "late_grace_minutes",
                             "leave_approvers"}
    r = client.put("/api/settings", json={"values": {"leave_approvers": "trainer"}}, headers=as_admin)
    assert r.status_code == 200 and r.json()["leave_approvers"] == "trainer"


def test_only_admin_can_change_leave_approvers(client, as_admin, as_ravi, as_priya, approvers):
    approvers("both")
    for who in (as_ravi, as_priya):
        assert client.patch("/api/settings", json={"leave_approvers": "trainer"}, headers=who).status_code == 403
    assert client.patch("/api/settings", json={"leave_approvers": "trainer"}).status_code == 401
    assert client.get("/api/settings", headers=as_admin).json()["leave_approvers"] == "both"


@pytest.mark.parametrize("bad", [{"leave_approvers": "everyone"}, {"leave_approvers": ""},
                                 {"leave_approvers": "admin", "late_grace_minutes": "-1"},
                                 {"trainer_can_approve_leave": "false"}, {"leave_approvers": ["admin"]}])
def test_bad_values_are_422_and_nothing_is_saved(client, as_admin, approvers, bad):
    approvers("both")
    r = client.patch("/api/settings", json=bad, headers=as_admin)
    assert r.status_code == 422, r.text
    assert client.get("/api/settings", headers=as_admin).json()["leave_approvers"] == "both"


def test_env_var_is_only_the_default(client, as_admin, approvers, monkeypatch):
    approvers("both")  # restores the stored value afterwards
    with SessionLocal() as db:
        db.delete(db.get(AppSetting, "leave_approvers"))
        db.commit()
    monkeypatch.setattr(get_settings(), "leave_approvers", "trainer")
    assert client.get("/api/settings", headers=as_admin).json()["leave_approvers"] == "trainer"
    # once the admin saves a value, it wins over the env var
    client.patch("/api/settings", json={"leave_approvers": "admin"}, headers=as_admin)
    assert client.get("/api/settings", headers=as_admin).json()["leave_approvers"] == "admin"


def test_approval_checks_read_the_stored_setting(client, as_admin, as_ravi, as_priya, approvers, monkeypatch):
    # the env default says "trainer", but the stored "admin" decides
    monkeypatch.setattr(get_settings(), "leave_approvers", "trainer")
    approvers("admin")
    lv = apply_leave(client, as_priya, 60)
    r = client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_ravi)
    assert r.status_code == 403
    assert client.get("/api/dashboard/trainer", headers=as_ravi).json()["can_decide_leave"] is False
    approvers("trainer")
    assert client.get("/api/dashboard/trainer", headers=as_ravi).json()["can_decide_leave"] is True
    r = client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_ravi)
    assert r.status_code == 200 and r.json()["status"] == "APPROVED"
