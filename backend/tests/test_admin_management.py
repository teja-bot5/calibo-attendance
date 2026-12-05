"""Batches, trainers, learners, transfers, CSV import, holidays and schedules through the API.

Each test builds its own batch so it doesn't disturb the seeded demo data other tests rely on.
"""
import itertools
from datetime import timedelta

from app.services.calendar import academy_today

_n = itertools.count(1)


def make_batch(client, as_admin, days_back=30, **extra):
    today = academy_today()
    body = {"name": f"Test batch {next(_n)} {today}", "course_name": "Testing",
            "start_date": (today - timedelta(days=days_back)).isoformat(),
            "end_date": (today + timedelta(days=60)).isoformat()} | extra
    r = client.post("/api/batches", json=body, headers=as_admin)
    assert r.status_code == 201, r.text
    return r.json()


def make_learner(client, as_admin, batch, email):
    r = client.post("/api/learners", headers=as_admin, json={
        "full_name": "Test Learner", "email": email, "batch_id": batch["id"], "start_date": batch["start_date"]})
    assert r.status_code == 201, r.text
    return r.json()


def past_class_day(client, as_admin, batch_id, back=3):
    d = academy_today() - timedelta(days=back)
    for _ in range(10):
        r = client.get("/api/attendance/roster", params={"batch_id": batch_id, "date": d.isoformat()},
                       headers=as_admin)
        if r.json()["is_working_day"]:
            return d
        d -= timedelta(days=1)
    raise AssertionError("no class day")


def test_create_batch_gets_code_and_default_schedule(client, as_admin):
    b = make_batch(client, as_admin, class_start_time="10:00")
    assert b["code"].startswith("BAT-") and b["status"] == "ACTIVE"
    assert b["schedules"][0]["weekdays"] == [0, 1, 2, 3, 4, 5]
    assert b["schedules"][0]["effective_from"] == b["start_date"]
    dup = client.post("/api/batches", headers=as_admin, json={
        "name": b["name"].upper(), "course_name": "x y", "start_date": b["start_date"], "end_date": b["end_date"]})
    assert dup.status_code == 409


def test_batch_dates_must_be_in_order(client, as_admin):
    r = client.post("/api/batches", headers=as_admin, json={
        "name": "Backwards batch", "course_name": "x y", "start_date": "2026-12-10", "end_date": "2026-12-01"})
    assert r.status_code == 422


def test_only_admin_creates_batches(client, as_ravi, as_priya):
    body = {"name": "Nope batch", "course_name": "x y", "start_date": "2026-12-01", "end_date": "2026-12-31"}
    assert client.post("/api/batches", json=body, headers=as_ravi).status_code == 403
    assert client.get("/api/batches", headers=as_priya).status_code == 403


def test_trainer_sees_own_batches_and_404_for_others(client, as_ravi, as_admin):
    mine = {b["name"] for b in client.get("/api/batches", headers=as_ravi).json()}
    assert mine == {"DIET Path-1 Batch-1", "DIET Path-2 Batch-1"}
    other = next(b for b in client.get("/api/batches", headers=as_admin).json() if b["name"] == "AI Academy Batch-1")
    assert client.get(f"/api/batches/{other['id']}", headers=as_ravi).status_code == 404


def test_multiple_trainers_per_batch_and_either_can_mark(client, as_admin, as_anita, as_kiran):
    b = next(b for b in client.get("/api/batches", headers=as_admin).json() if b["name"] == "DIET Path-2 Batch-2")
    assert {t["full_name"] for t in b["trainers"]} == {"Anita Desai", "Kiran Kumar"}
    for headers in (as_anita, as_kiran):
        assert client.get("/api/attendance/roster", params={"batch_id": b["id"]}, headers=headers).status_code == 200


def test_trainer_account_with_temp_password(client, as_admin):
    r = client.post("/api/trainers", headers=as_admin, json={"full_name": "New Trainer", "email": "new.t@calibo-test.demo"})
    assert r.status_code == 201
    t, pw = r.json()["trainer"], r.json()["temp_password"]
    assert t["trainer_code"].startswith("TRN-")
    login = client.post("/api/auth/login", json={"login": "new.t@calibo-test.demo", "password": pw})
    assert login.status_code == 200 and login.json()["user"]["must_change_password"] is True
    assert client.post("/api/trainers", headers=as_admin,
                       json={"full_name": "Again", "email": "NEW.T@calibo-test.demo"}).status_code == 409
    client.post(f"/api/trainers/{t['trainer_id']}/deactivate", headers=as_admin)
    assert client.post("/api/auth/login", json={"login": "new.t@calibo-test.demo", "password": pw}).status_code == 403


def test_assign_trainer_then_remove(client, as_admin):
    b = make_batch(client, as_admin)
    t = client.post("/api/trainers", headers=as_admin, json={"full_name": "Second T", "email": "second.t@calibo-test.demo"})
    tid = t.json()["trainer"]["trainer_id"]
    r = client.post(f"/api/batches/{b['id']}/trainers", json={"trainer_id": tid, "is_primary": True}, headers=as_admin)
    assert [x["trainer_id"] for x in r.json()["trainers"]] == [tid]
    assert client.delete(f"/api/batches/{b['id']}/trainers/{tid}", headers=as_admin).status_code == 204
    assert client.delete(f"/api/batches/{b['id']}/trainers/{tid}", headers=as_admin).status_code == 404


def test_learner_scope_on_profile(client, as_priya, as_admin):
    me = client.get("/api/auth/me", headers=as_priya).json()
    assert client.get(f"/api/learners/{me['learner_id']}", headers=as_priya).status_code == 200
    other = next(x for x in client.get("/api/learners", headers=as_admin).json() if x["learner_id"] != me["learner_id"])
    assert client.get(f"/api/learners/{other['learner_id']}", headers=as_priya).status_code == 404


def test_trainer_learner_list_is_scoped(client, as_ravi, as_admin):
    ravi_batches = {b["id"] for b in client.get("/api/batches", headers=as_ravi).json()}
    everyone = client.get("/api/learners", headers=as_admin).json()
    outsider = next(x for x in everyone if x["batch_id"] and x["batch_id"] not in ravi_batches
                    and x["batch_name"] != "DIET Path-2 Batch-1")
    seen = {x["learner_id"] for x in client.get("/api/learners", headers=as_ravi).json()}
    assert outsider["learner_id"] not in seen
    assert client.get(f"/api/learners/{outsider['learner_id']}", headers=as_ravi).status_code == 404


def test_transfer_keeps_history_and_one_active_batch(client, as_admin):
    a, b = make_batch(client, as_admin), make_batch(client, as_admin)
    lr = make_learner(client, as_admin, a, "mover@calibo-test.demo")["learner"]
    assert client.post(f"/api/learners/{lr['learner_id']}/assign", headers=as_admin,
                       json={"batch_id": b["id"], "start_date": b["start_date"]}).status_code == 409
    eff = academy_today() + timedelta(days=1)
    r = client.post(f"/api/learners/{lr['learner_id']}/transfer", headers=as_admin,
                    json={"to_batch_id": b["id"], "effective_date": eff.isoformat()})
    assert r.status_code == 200, r.text
    hist = r.json()["history"]
    assert [h["batch_id"] for h in hist] == [a["id"], b["id"]]
    assert hist[0]["end_date"] == academy_today().isoformat() and hist[1]["end_date"] is None
    assert r.json()["batch_id"] == b["id"]


def test_transfer_refused_when_old_batch_has_marks_after_date(client, as_admin):
    a, b = make_batch(client, as_admin), make_batch(client, as_admin)
    lr = make_learner(client, as_admin, a, "marked.mover@calibo-test.demo")["learner"]
    d = past_class_day(client, as_admin, a["id"])
    client.post("/api/attendance/mark", headers=as_admin, json={
        "batch_id": a["id"], "date": d.isoformat(), "entries": [{"learner_id": lr["learner_id"], "status": "PRESENT"}]})
    r = client.post(f"/api/learners/{lr['learner_id']}/transfer", headers=as_admin,
                    json={"to_batch_id": b["id"], "effective_date": d.isoformat()})
    assert r.status_code == 409


def test_csv_import_rejects_bad_rows_with_reasons(client, as_admin):
    b = make_batch(client, as_admin)
    csv_text = (
        "Name,Email,Mobile,Batch\n"
        f"Good One,good.one@calibo-test.demo,9876543210,{b['code']}\n"
        f"Good Two,good.two@calibo-test.demo,,\n"
        ",no.name@calibo-test.demo,,\n"
        "Bad Email,not-an-email,,\n"
        "Taken,priya@calibo.demo,,\n"
        "Twice,good.one@calibo-test.demo,,\n"
        "Wrong Batch,wrong.batch@calibo-test.demo,,BAT-999\n"
        "Short Phone,short.phone@calibo-test.demo,12345,\n"
    )
    r = client.post("/api/learners/import", headers=as_admin, data={"batch_id": str(b["id"])},
                    files={"file": ("learners.csv", csv_text.encode(), "text/csv")})
    assert r.status_code == 200, r.text
    out = r.json()
    assert [c["email"] for c in out["created"]] == ["good.one@calibo-test.demo", "good.two@calibo-test.demo"]
    assert all(c["temp_password"] and c["batch_name"] == b["name"] for c in out["created"])
    reasons = {x["row"]: x["reasons"] for x in out["rejected"]}
    assert reasons == {
        4: ["Name is missing"],
        5: ["Email is not valid"],
        6: ["Email is already registered"],
        7: ["Same email as row 2"],
        8: ["No batch called BAT-999"],
        9: ["Mobile must be 10 to 15 digits"],
    }
    roster = client.get(f"/api/batches/{b['id']}", headers=as_admin).json()
    assert {x["email"] for x in roster["learners"]} == {"good.one@calibo-test.demo", "good.two@calibo-test.demo"}


def test_csv_import_duplicate_inside_file(client, as_admin):
    csv_text = "name,email\nAa Bb,dup.in.file@calibo-test.demo\nCc Dd,DUP.in.file@calibo-test.demo\n"
    out = client.post("/api/learners/import", headers=as_admin,
                      files={"file": ("x.csv", csv_text.encode(), "text/csv")}).json()
    assert len(out["created"]) == 1
    assert out["rejected"] == [{"row": 3, "email": "dup.in.file@calibo-test.demo", "reasons": ["Same email as row 2"]}]


def test_csv_import_missing_column_refuses_file(client, as_admin):
    r = client.post("/api/learners/import", headers=as_admin,
                    files={"file": ("x.csv", b"name,phone\nA B,9876543210\n", "text/csv")})
    assert r.status_code == 422 and "email" in r.json()["detail"]


def test_holiday_on_marked_day_needs_confirm_and_stops_counting(client, as_admin):
    b = make_batch(client, as_admin)
    lr = make_learner(client, as_admin, b, "holiday.case@calibo-test.demo")["learner"]
    d = past_class_day(client, as_admin, b["id"])
    client.post("/api/attendance/mark", headers=as_admin, json={
        "batch_id": b["id"], "date": d.isoformat(), "entries": [{"learner_id": lr["learner_id"], "status": "ABSENT"}]})
    before = client.get(f"/api/attendance/summary/{lr['learner_id']}", headers=as_admin).json()
    assert before["absent"] == 1

    body = {"date": d.isoformat(), "name": "Rain day", "batch_id": b["id"]}
    r = client.post("/api/holidays", json=body, headers=as_admin)
    assert r.status_code == 409 and r.json()["details"] == {"requires_confirm": True, "impacted_marks": 1}
    r = client.post("/api/holidays", json=body | {"confirm": True}, headers=as_admin)
    assert r.status_code == 201 and r.json()["batch_name"] == b["name"]
    after = client.get(f"/api/attendance/summary/{lr['learner_id']}", headers=as_admin).json()
    assert after["absent"] == 0 and after["working_days"] == before["working_days"] - 1
    assert client.post("/api/holidays", json=body | {"confirm": True}, headers=as_admin).status_code == 409


def test_extra_class_day_can_be_marked(client, as_admin):
    b = make_batch(client, as_admin)
    lr = make_learner(client, as_admin, b, "sunday.class@calibo-test.demo")["learner"]
    today = academy_today()
    sunday = today - timedelta(days=(today.weekday() + 1) % 7 or 7)
    entry = {"batch_id": b["id"], "date": sunday.isoformat(),
             "entries": [{"learner_id": lr["learner_id"], "status": "PRESENT"}]}
    assert client.post("/api/attendance/mark", json=entry, headers=as_admin).status_code == 422
    r = client.post("/api/holidays", headers=as_admin, json={
        "date": sunday.isoformat(), "name": "Make-up", "batch_id": b["id"], "kind": "EXTRA_CLASS"})
    assert r.status_code == 201
    assert client.post("/api/attendance/mark", json=entry, headers=as_admin).status_code == 200


def test_schedule_change_with_effective_date(client, as_admin):
    b = make_batch(client, as_admin)
    lr = make_learner(client, as_admin, b, "schedule.case@calibo-test.demo")["learner"]
    today = academy_today()
    saturday = today - timedelta(days=(today.weekday() - 5) % 7 or 7)
    client.post("/api/attendance/mark", headers=as_admin, json={
        "batch_id": b["id"], "date": saturday.isoformat(),
        "entries": [{"learner_id": lr["learner_id"], "status": "PRESENT"}]})
    body = {"weekdays": [0, 1, 2, 3, 4], "effective_from": (saturday - timedelta(days=1)).isoformat()}
    r = client.post(f"/api/batches/{b['id']}/schedules", json=body, headers=as_admin)
    assert r.status_code == 409 and r.json()["details"]["impacted_marks"] == 1
    r = client.post(f"/api/batches/{b['id']}/schedules", json=body | {"confirm": True}, headers=as_admin)
    assert r.status_code == 200 and r.json()["weekdays"] == [0, 1, 2, 3, 4]
    roster = client.get("/api/attendance/roster", params={"batch_id": b["id"], "date": saturday.isoformat()},
                        headers=as_admin).json()
    assert roster["is_working_day"] is False
    early_sat = saturday - timedelta(days=7)
    if early_sat >= academy_today() - timedelta(days=30):
        roster = client.get("/api/attendance/roster", params={"batch_id": b["id"], "date": early_sat.isoformat()},
                            headers=as_admin).json()
        assert roster["is_working_day"] is True  # before the effective date, Saturdays were class days


def test_completed_batch_is_admin_only_and_every_edit_is_audited(client, as_admin):
    t = client.post("/api/trainers", headers=as_admin,
                    json={"full_name": "Closed T", "email": "closed.t@calibo-test.demo"}).json()
    b = make_batch(client, as_admin, trainer_ids=[t["trainer"]["trainer_id"]])
    lr = make_learner(client, as_admin, b, "closed.batch@calibo-test.demo")["learner"]
    trainer = {"Authorization": "Bearer " + client.post("/api/auth/login", json={
        "login": "closed.t@calibo-test.demo", "password": t["temp_password"]}).json()["access_token"]}
    d = past_class_day(client, as_admin, b["id"], back=1)
    client.post(f"/api/batches/{b['id']}/status", json={"status": "COMPLETED"}, headers=as_admin)

    entry = {"batch_id": b["id"], "date": d.isoformat(), "entries": [{"learner_id": lr["learner_id"], "status": "PRESENT"}]}
    assert client.post("/api/attendance/mark", json=entry, headers=trainer).status_code == 403
    assert client.post("/api/attendance/mark", json=entry, headers=as_admin).status_code == 422  # reason needed
    r = client.post("/api/attendance/mark", json=entry | {"reason": "Late register from trainer"}, headers=as_admin)
    assert r.status_code == 200 and r.json()["created"] == 1
    entry["entries"][0]["status"] = "LATE"
    client.post("/api/attendance/mark", json=entry | {"reason": "Arrived 10:20"}, headers=as_admin)

    log = client.get("/api/attendance/audit", params={"learner_id": lr["learner_id"]}, headers=as_admin).json()
    assert [(x["old_status"], x["new_status"], x["reason"]) for x in log] == [
        ("PRESENT", "LATE", "Arrived 10:20"),
        (None, "PRESENT", "Late register from trainer"),
    ]
    assert all(x["source"] == "ADMIN_CORRECTION" and x["changed_by_name"] == "Academy Admin" for x in log)
