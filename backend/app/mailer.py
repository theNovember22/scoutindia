from __future__ import annotations

import smtplib
from email.message import EmailMessage
from typing import Optional

from .config import settings


class SendGuardError(ValueError):
    """Raised when a send attempt targets a non-self / non-test recipient."""


def validate_test_recipient(to_email: str, profile_email: Optional[str]) -> str:
    target = to_email.strip().lower()
    allowed: set[str] = set()
    if settings.TEST_RECIPIENT_EMAIL:
        allowed.add(settings.TEST_RECIPIENT_EMAIL)
    if profile_email:
        allowed.add(profile_email.strip().lower())

    if not allowed:
        raise SendGuardError(
            "Test-mode safeguard: set your own email on your profile (or TEST_RECIPIENT_EMAIL) before sending a test email."
        )
    if target not in allowed:
        raise SendGuardError(
            f"Test-mode safeguard blocked send to '{target}'. Only your own test address ({', '.join(sorted(allowed))}) is permitted."
        )
    return target


def send_test_email(to_email: str, profile_email: Optional[str], subject: str, body: str) -> dict[str, str | bool]:
    verified_target = validate_test_recipient(to_email, profile_email)

    if settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASS:
        msg = EmailMessage()
        msg["Subject"] = f"[TEST MODE] {subject}"
        msg["From"] = settings.SMTP_FROM
        msg["To"] = verified_target
        msg.set_content(body)

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASS)
            server.send_message(msg)

        return {
            "delivered": True,
            "mode": "smtp",
            "recipient": verified_target,
            "test_mode_guard": "PASSED (self-only)",
            "message": f"Test email delivered via SMTP to {verified_target}.",
        }

    return {
        "delivered": True,
        "mode": "simulated",
        "recipient": verified_target,
        "test_mode_guard": "PASSED (self-only)",
        "message": f"Test-mode simulated delivery to {verified_target} (configure SMTP_* env vars for live inbox delivery).",
    }
