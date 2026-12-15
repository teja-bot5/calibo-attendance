"""Outgoing email. No extra dependency.

Transport, in order:
1. Brevo HTTP API when BREVO_API_KEY is set (works on hosts that block SMTP ports, like Render's free plan).
2. SMTP (Python's smtplib) when SMTP_HOST is set.
3. Neither: nothing is sent and the message is written to the server log, so local development
   works without an email account.
"""
import json
import logging
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import parseaddr

from app.core.config import get_settings

log = logging.getLogger("calibo.mail")

BREVO_URL = "https://api.brevo.com/v3/smtp/email"


class MailError(RuntimeError):
    """The mail provider refused the message or could not be reached."""


def brevo_payload(sender: str, to: str, subject: str, body: str) -> dict:
    name, addr = parseaddr(sender)
    sender_obj = {"email": addr}
    if name:
        sender_obj["name"] = name
    return {"sender": sender_obj, "to": [{"email": to}], "subject": subject, "textContent": body}


def _send_brevo(api_key: str, sender: str, to: str, subject: str, body: str) -> None:
    req = urllib.request.Request(
        BREVO_URL,
        data=json.dumps(brevo_payload(sender, to, subject, body)).encode(),
        headers={"api-key": api_key, "accept": "application/json", "content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:  # noqa: S310 (fixed https URL)
            if resp.status >= 300:
                raise MailError(f"Brevo answered {resp.status}")
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        raise MailError(f"Brevo answered {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise MailError(f"Brevo unreachable: {e.reason}") from e


def _send_smtp(s, to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.mail_from, to, subject
    msg.set_content(body)
    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
        if s.smtp_starttls:
            smtp.starttls()
        if s.smtp_user:
            smtp.login(s.smtp_user, s.smtp_password)
        smtp.send_message(msg)


def send_email(to: str, subject: str, body: str) -> None:
    s = get_settings()
    if s.brevo_api_key:
        _send_brevo(s.brevo_api_key, s.mail_from, to, subject, body)
        return
    if s.smtp_host:
        _send_smtp(s, to, subject, body)
        return
    log.warning("No mail transport set (BREVO_API_KEY / SMTP_HOST); email to %s not sent. Subject: %s\n%s", to, subject, body)
