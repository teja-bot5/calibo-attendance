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


def test_trainer_mode_falls_back_to_admin_when_batch_has_no_trainer(client, approvers, as_admin):
    """LEAVE_APPROVERS=trainer, but the batch has no active trainer: an admin may decide."""
    from tests.test_admin_management import make_batch

    approvers("trainer")
    b = make_batch(client, as_admin)  # created with no trainer
    made = client.post("/api/learners", headers=as_admin, json={
        "full_name": "No Trainer Learner", "email": "no.trainer@calibo-test.demo", "batch_id": b["id"],
        "start_date": b["start_date"]}).json()
    login = client.post("/api/auth/login", json={"login": "no.trainer@calibo-test.demo",
                                                 "password": made["temp_password"]}).json()
    learner = {"Authorization": f"Bearer {login['access_token']}"}
    lv = apply_leave(client, learner, 5)
    assert any(n["title"] == "New leave request" and "No Trainer Learner" in n["body"]
               for n in client.get("/api/notifications", headers=as_admin).json())
    r = client.post(f"/api/leaves/{lv['id']}/decision", json={"approve": True}, headers=as_admin)
    assert r.status_code == 200 and r.json()["status"] == "APPROVED"

    # once a trainer is assigned, trainer-only mode applies again
    t = client.post("/api/trainers", headers=as_admin,
                    json={"full_name": "Late Trainer", "email": "late.trainer@calibo-test.demo"}).json()
    client.post(f"/api/batches/{b['id']}/trainers", json={"trainer_id": t["trainer"]["trainer_id"]}, headers=as_admin)
    lv2 = apply_leave(client, learner, 12)
    assert client.post(f"/api/leaves/{lv2['id']}/decision", json={"approve": True}, headers=as_admin).status_code == 403
