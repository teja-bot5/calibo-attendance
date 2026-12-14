"""GET/PUT /api/settings also report LEAVE_APPROVERS (server config), read-only."""
import pytest

from app.core.config import get_settings


@pytest.mark.parametrize("mode", ["trainer", "admin", "both"])
def test_settings_report_leave_approvers(client, as_admin, monkeypatch, mode):
    monkeypatch.setattr(get_settings(), "leave_approvers", mode)
    r = client.get("/api/settings", headers=as_admin)
    assert r.status_code == 200 and r.json()["leave_approvers"] == mode
    # Saving the editable rules returns it too.
    current = r.json()["late_grace_minutes"]
    r = client.put("/api/settings", json={"values": {"late_grace_minutes": current}}, headers=as_admin)
    assert r.status_code == 200 and r.json()["leave_approvers"] == mode


def test_leave_approvers_cannot_be_changed_through_settings(client, as_admin):
    before = get_settings().leave_approvers
    other = "admin" if before != "admin" else "trainer"
    r = client.put("/api/settings", json={"values": {"leave_approvers": other}}, headers=as_admin)
    assert r.status_code == 422
    assert client.get("/api/settings", headers=as_admin).json()["leave_approvers"] == before
