"""LEAVE_APPROVERS (server config) decides who may approve/reject; revoke is admin-only and REVOKED."""
import pytest

from app.core.config import get_settings
from tests.conftest import apply_leave


@pytest.fixture
def approvers(monkeypatch):
    def set_mode(mode):
        monkeypatch.setattr(get_settings(), "leave_approvers", mode)
    return set_mode


def test_admin_only_mode_blocks_trainer(client, approvers, as_priya, as_ravi, as_admin):
    approvers("admin")
    lv = apply_leave(client, as_priya, 30)
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_ravi).status_code == 403
    r = client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_admin)
    assert r.status_code == 200 and r.json()["status"] == "APPROVED"


def test_trainer_only_mode_blocks_admin(client, approvers, as_priya, as_ravi, as_admin):
    approvers("trainer")
    lv = apply_leave(client, as_priya, 34)
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_admin).status_code == 403
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_ravi).status_code == 200


def test_both_mode_trainer_of_other_batch_gets_404(client, approvers, as_priya, as_anita, as_ravi):
    approvers("both")
    lv = apply_leave(client, as_priya, 38)
    # Anita is not assigned to Priya's batch: she must not learn the leave exists.
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_anita).status_code == 404
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_ravi).status_code == 200


def test_learner_can_never_decide(client, approvers, as_priya):
    approvers("both")
    lv = apply_leave(client, as_priya, 42)
    assert client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_priya).status_code == 403


def test_revoke_sets_revoked_and_is_admin_only(client, approvers, as_priya, as_ravi, as_admin):
    approvers("both")
    lv = apply_leave(client, as_priya, 46)
    client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_ravi)
    body = {"remarks": "Applied for the wrong week"}
    assert client.post(f"/api/leaves/{lv['id']}/revoke", json=body, headers=as_ravi).status_code == 403
    r = client.post(f"/api/leaves/{lv['id']}/revoke", json=body, headers=as_admin)
    assert r.status_code == 200
    assert r.json()["status"] == "REVOKED" and r.json()["revoke_reason"] == body["remarks"]
