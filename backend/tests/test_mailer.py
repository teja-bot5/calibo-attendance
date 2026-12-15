"""Mail transport: Brevo payload shape, transport choice, and a failing provider never breaks forgot-password."""
from app.core.config import get_settings
from app.services import mailer


def test_brevo_payload_splits_sender_name():
    p = mailer.brevo_payload("Calibo Attendance <no-reply@calibo.academy>", "a@b.demo", "Hi", "Body")
    assert p == {"sender": {"name": "Calibo Attendance", "email": "no-reply@calibo.academy"},
                 "to": [{"email": "a@b.demo"}], "subject": "Hi", "textContent": "Body"}
    assert mailer.brevo_payload("x@y.demo", "a@b.demo", "s", "b")["sender"] == {"email": "x@y.demo"}


def test_brevo_used_when_key_set(monkeypatch):
    calls = []
    s = get_settings()
    monkeypatch.setattr(s, "brevo_api_key", "test-key")
    monkeypatch.setattr(s, "smtp_host", "smtp.example")
    monkeypatch.setattr(mailer, "_send_brevo", lambda key, sender, to, subj, body: calls.append(("brevo", key, to)))
    monkeypatch.setattr(mailer, "_send_smtp", lambda *a: calls.append(("smtp",)))
    mailer.send_email("a@b.demo", "s", "b")
    assert calls == [("brevo", "test-key", "a@b.demo")]


def test_no_transport_only_logs(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "brevo_api_key", "")
    monkeypatch.setattr(s, "smtp_host", "")
    mailer.send_email("a@b.demo", "s", "b")  # no exception, nothing sent


def test_provider_failure_keeps_same_reply(client, monkeypatch):
    def boom(*a):
        raise mailer.MailError("Brevo answered 401")
    monkeypatch.setattr(mailer, "send_email", boom)
    r = client.post("/api/auth/forgot-password", json={"email": "priya@calibo.demo"})
    assert r.status_code == 200
