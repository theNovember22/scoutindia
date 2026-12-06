from __future__ import annotations

import hashlib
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
DISPOSABLE_DOMAINS = {
    "mailinator.com",
    "guerrillamail.com",
    "guerrillamail.org",
    "tempmail.com",
    "temp-mail.org",
    "10minutemail.com",
    "yopmail.com",
    "throwawaymail.com",
    "sharklasers.com",
    "trashmail.com",
    "getnada.com",
    "dispostable.com",
    "fakeinbox.com",
    "mohmal.com",
    "maildrop.cc",
    "mintemail.com",
    "emailondeck.com",
    "burnermail.io",
}
MAX_BODY_CHARS = 5000
TEST_FOOTER = "Sent by ScoutIndia as a test to yourself. No real founder was emailed."


class SendGuardError(ValueError):
    """Raised when a send attempt violates test-mode allowlist or contact blocklist."""


class MailValidationError(ValueError):
    """Raised when email syntax or body length is invalid."""


def hash_otp(code: str) -> str:
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def verify_pow(email: str, pow_ts: str, pow_nonce: str) -> bool:
    digest = hashlib.sha256(f"{email.strip().lower()}:{pow_ts}:{pow_nonce}".encode("utf-8")).hexdigest()
    return digest.startswith("00")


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


def is_disposable_domain(email: str) -> bool:
    domain = email.strip().lower().split("@")[-1]
    return domain in DISPOSABLE_DOMAINS


def check_address_allowed_for_otp(email: str) -> str:
    target = validate_email_syntax(email)
    if is_reserved_or_synthetic_domain(target):
        raise SendGuardError(f"Blocked '{target}': reserved/synthetic domains cannot be used.")
    if is_disposable_domain(target):
        raise SendGuardError(f"Blocked '{target}': disposable email domains are not permitted.")
    if is_email_in_people_table(target):
        raise SendGuardError(f"Blocked '{target}': this address belongs to a contact in the database.")
    return target


def validate_test_recipient(
    to_email: str,
    confirmed_emails: Optional[list[str]] = None,
) -> str:
    target = check_address_allowed_for_otp(to_email)

    allowed: set[str] = set()
    if settings.TEST_RECIPIENT_EMAIL and not is_reserved_or_synthetic_domain(settings.TEST_RECIPIENT_EMAIL):
        allowed.add(settings.TEST_RECIPIENT_EMAIL.strip().lower())
    for ce in confirmed_emails or []:
        if ce and not is_reserved_or_synthetic_domain(ce):
            allowed.add(ce.strip().lower())

    if not allowed or target not in allowed:
        raise SendGuardError(
            "Verify your email to send test emails to yourself. Non-verified recipients are blocked."
        )
    return target


def _build_safe_html(body: str) -> str:
    escaped = html.escape(body)
    paragraphs = "".join(f"<p>{line or '&nbsp;'}</p>" for line in escaped.splitlines())
    return f"<!doctype html><html><body>{paragraphs}</body></html>"


def _parse_sender(mail_from: str) -> tuple[str, str]:
    m = re.match(r"^\s*(.*?)\s*<([^>]+)>\s*$", mail_from)
    if m:
        return (m.group(1).strip('" ') or "ScoutIndia", m.group(2).strip())
    return ("ScoutIndia", mail_from.strip())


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


class BrevoDriver:
    name = "brevo"

    def send(
        self,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
        reply_to: Optional[str] = None,
    ) -> str:
        sender_name, sender_email = _parse_sender(settings.MAIL_FROM)
        payload: dict[str, Any] = {
            "sender": {"name": sender_name, "email": sender_email},
            "to": [{"email": to_email}],
            "subject": subject,
            "textContent": text_body,
            "htmlContent": html_body,
        }
        if reply_to:
            payload["replyTo"] = {"email": reply_to}

        resp = httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": settings.BREVO_API_KEY,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json=payload,
            timeout=10.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Brevo API error ({resp.status_code}): {resp.text}")
        data = resp.json()
        return str(data.get("messageId") or f"brevo-{uuid.uuid4().hex[:12]}")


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
    if driver == "brevo" and settings.BREVO_API_KEY:
        return BrevoDriver()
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

    verified_target = validate_test_recipient(to_email, confirmed_emails)
    full_body = body.rstrip()
    if candidate_details:
        full_body = f"{full_body}\n\n---\n{candidate_details}"
    full_body = f"{full_body}\n{TEST_FOOTER}"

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
        "message": f"Sent to {verified_target}. Check your inbox (and spam). (ID: {message_id})",
    }


def send_verification_code_email(
    to_email: str,
    code: str,
    provider: Optional[MailProvider] = None,
) -> dict[str, Any]:
    target = check_address_allowed_for_otp(to_email)
    active_provider = provider or get_mail_provider()
    text_body = (
        f"Your ScoutIndia 6-digit verification code is: {code}\n\n"
        f"This code expires in 10 minutes.\n\n{TEST_FOOTER}"
    )
    msg_id = active_provider.send(
        to_email=target,
        subject="ScoutIndia — Confirm your email address",
        text_body=text_body,
        html_body=_build_safe_html(text_body),
    )
    return {"mode": active_provider.name, "provider_message_id": msg_id}
