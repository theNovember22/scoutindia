from __future__ import annotations

import html
import re
import smtplib
import uuid
from email.message import EmailMessage
from typing import Any, Optional, Protocol

import httpx

from .config import settings
from .db import is_email_in_people_table

EMAIL_REGEX = re.compile(r"^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$")
RESERVED_DOMAINS = ("example.com", "example.org", "example.net")
RESERVED_TLDS = (".invalid", ".test", ".localhost")
MAX_BODY_CHARS = 5000


class SendGuardError(ValueError):
    """Raised when a send attempt violates test-mode allowlist or contact blocklist."""


class MailValidationError(ValueError):
    """Raised when email syntax or body length is invalid."""


def validate_email_syntax(email: str) -> str:
    clean = email.strip().lower()
    if not EMAIL_REGEX.match(clean):
        raise MailValidationError(f"Invalid email address syntax: '{email}'.")
    return clean


def is_reserved_or_synthetic_domain(email: str) -> bool:
    domain = email.strip().lower().split("@")[-1]
    if domain in RESERVED_DOMAINS:
        return True
    return any(domain.endswith(tld) for tld in RESERVED_TLDS)


def validate_test_recipient(
    to_email: str,
    profile_email: Optional[str],
    confirmed_emails: Optional[list[str]] = None,
) -> str:
    target = validate_email_syntax(to_email)

    if is_reserved_or_synthetic_domain(target):
        raise SendGuardError(
            f"Blocked send to '{target}': reserved/synthetic domains (example.com, .invalid) cannot receive mail."
        )

    if is_email_in_people_table(target):
        raise SendGuardError(
            f"Blocked send to '{target}': this address belongs to a contact in the database. Test mode only delivers to your own address."
        )

    allowed: set[str] = set()
    if settings.TEST_RECIPIENT_EMAIL and not is_reserved_or_synthetic_domain(settings.TEST_RECIPIENT_EMAIL):
        allowed.add(settings.TEST_RECIPIENT_EMAIL.strip().lower())
    if profile_email and not is_reserved_or_synthetic_domain(profile_email):
        allowed.add(profile_email.strip().lower())
    for ce in confirmed_emails or []:
        if ce and not is_reserved_or_synthetic_domain(ce):
            allowed.add(ce.strip().lower())

    if not allowed:
        raise SendGuardError(
            "Test mode requires your own email on your profile (or a confirmed test address under Account > Outreach)."
        )
    if target not in allowed:
        raise SendGuardError(
            f"Test-mode safeguard blocked send to '{target}'. Only your own verified addresses ({', '.join(sorted(allowed))}) are permitted."
        )
    return target


def _build_safe_html(body: str) -> str:
    escaped = html.escape(body)
    paragraphs = "".join(f"<p>{line or '&nbsp;'}</p>" for line in escaped.splitlines())
    return f"<!doctype html><html><body>{paragraphs}</body></html>"


class MailProvider(Protocol):
    name: str

    def send(
        self,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
        reply_to: Optional[str] = None,
    ) -> str: ...


class SmtpDriver:
    name = "smtp"

    def send(
        self,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
        reply_to: Optional[str] = None,
    ) -> str:
        msg_id = f"<{uuid.uuid4().hex}@scoutindia.local>"
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM
        msg["To"] = to_email
        msg["Message-ID"] = msg_id
        if reply_to:
            msg["Reply-To"] = reply_to
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASS:
                server.login(settings.SMTP_USER, settings.SMTP_PASS)
            server.send_message(msg)
        return msg_id


class ResendDriver:
    name = "resend"

    def send(
        self,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
        reply_to: Optional[str] = None,
    ) -> str:
        payload: dict[str, Any] = {
            "from": settings.MAIL_FROM,
            "to": [to_email],
            "subject": subject,
            "text": text_body,
            "html": html_body,
        }
        if reply_to:
            payload["reply_to"] = reply_to

        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=10.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Resend API error ({resp.status_code}): {resp.text}")
        data = resp.json()
        return str(data.get("id") or f"resend-{uuid.uuid4().hex[:12]}")


class SimulatedDriver:
    name = "simulated"

    def send(
        self,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
        reply_to: Optional[str] = None,
    ) -> str:
        return f"sim-{uuid.uuid4().hex[:12]}"


def get_mail_provider() -> MailProvider:
    driver = settings.MAIL_DRIVER
    if driver == "resend" and settings.RESEND_API_KEY:
        return ResendDriver()
    if driver == "smtp" and settings.SMTP_HOST:
        return SmtpDriver()
    return SimulatedDriver()


def send_test_email(
    to_email: str,
    profile_email: Optional[str],
    subject: str,
    body: str,
    confirmed_emails: Optional[list[str]] = None,
    provider: Optional[MailProvider] = None,
    sender_name: Optional[str] = None,
    candidate_details: Optional[str] = None,
) -> dict[str, Any]:
    if len(body) > MAX_BODY_CHARS:
        raise MailValidationError(f"Email body exceeds {MAX_BODY_CHARS} characters.")

    verified_target = validate_test_recipient(to_email, profile_email, confirmed_emails)
    full_body = body.rstrip()
    if candidate_details:
        full_body = f"{full_body}\n\n---\nSent via ScoutIndia\n{candidate_details}"
    safe_html = _build_safe_html(full_body)
    reply_to = (
        validate_email_syntax(profile_email)
        if profile_email and EMAIL_REGEX.match(profile_email.strip().lower())
        else verified_target
    )

    active_provider = provider or get_mail_provider()
    message_id = active_provider.send(
        to_email=verified_target,
        subject=subject.strip(),
        text_body=full_body,
        html_body=safe_html,
        reply_to=reply_to,
    )

    mode = active_provider.name
    return {
        "delivered": True,
        "mode": mode,
        "recipient": verified_target,
        "provider_message_id": message_id,
        "test_mode_guard": "PASSED (self-only)",
        "message": (
            f"Delivered via {mode} to {verified_target} (ID: {message_id}). Check your inbox."
            if mode != "simulated"
            else f"Test-mode simulated delivery to {verified_target} (ID: {message_id}). Configure MAIL_DRIVER=smtp or resend for inbox delivery."
        ),
    }


def send_verification_code_email(
    to_email: str,
    code: str,
    provider: Optional[MailProvider] = None,
) -> dict[str, Any]:
    target = validate_email_syntax(to_email)
    if is_reserved_or_synthetic_domain(target) or is_email_in_people_table(target):
        raise SendGuardError(f"Cannot register reserved or contact address '{target}'.")

    active_provider = provider or get_mail_provider()
    text_body = f"Your ScoutIndia test-address verification code is: {code}\n\nEnter this 6-digit code in Account > Outreach > My test addresses."
    msg_id = active_provider.send(
        to_email=target,
        subject="ScoutIndia — Confirm your test email address",
        text_body=text_body,
        html_body=_build_safe_html(text_body),
    )
    return {"mode": active_provider.name, "provider_message_id": msg_id}
