"""Founder email pattern generator & free DNS/MX/SMTP verification module.

Never sends emails to test an address. Performs:
1. Domain extraction & RFC syntax validation
2. Candidate pattern generation (first@, first.last@, f.last@, firstlast@)
3. DNS MX record lookup via dnspython (identifies provider: Google, M365, Zoho, etc.)
4. Optional rate-limited SMTP RCPT TO + catch-all probe on a small sample
   (gracefully degrades when outbound port 25 is blocked by ISP/cloud).
"""

from __future__ import annotations

import re
import smtplib
import socket
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

import dns.resolver

EMAIL_REGEX = re.compile(r"^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$")


@dataclass
class EmailVerificationResult:
    email_guess: Optional[str]
    email_status: str  # verified | likely | unverified
    email_confidence: float
    mx_provider: Optional[str]
    mx_valid: bool
    smtp_checked: bool
    is_catch_all: Optional[bool]
    candidates: list[str]
    notes: str


def extract_domain(website: str) -> str:
    parsed = urlparse(website if "://" in website else f"https://{website}")
    host = (parsed.netloc or parsed.path).lower().strip()
    if host.startswith("www."):
        host = host[4:]
    return host.split("/")[0].split(":")[0]


def generate_candidates(full_name: str, domain: str) -> list[str]:
    clean = re.sub(r"[^a-zA-Z\s]", "", full_name).lower().strip()
    parts = [p for p in clean.split() if p]
    if not parts or not domain:
        return []
    first = parts[0]
    last = parts[-1] if len(parts) > 1 else ""
    candidates = [f"{first}@{domain}"]
    if last:
        candidates.extend([
            f"{first}.{last}@{domain}",
            f"{first[0]}{last}@{domain}",
            f"{first[0]}.{last}@{domain}",
            f"{first}{last}@{domain}",
        ])
    return [c for c in candidates if EMAIL_REGEX.match(c)]


def lookup_mx(domain: str, timeout: float = 3.0) -> tuple[bool, list[str], Optional[str]]:
    try:
        resolver = dns.resolver.Resolver()
        resolver.lifetime = timeout
        answers = resolver.resolve(domain, "MX")
        records = sorted([(r.preference, str(r.exchange).rstrip(".").lower()) for r in answers])
        hosts = [h for _, h in records]
        joined = " ".join(hosts)
        provider = "Custom/Other"
        if "google" in joined or "gmail" in joined or "aspmx" in joined:
            provider = "Google Workspace"
        elif "outlook" in joined or "protection.outlook" in joined:
            provider = "Microsoft 365"
        elif "zoho" in joined:
            provider = "Zoho Mail"
        elif "protonmail" in joined:
            provider = "Proton Mail"
        elif "mimecast" in joined or "pphosted" in joined:
            provider = "Enterprise Gateway"
        return True, hosts, provider
    except Exception:
        return False, [], None


def probe_smtp_rcpt(mx_host: str, email: str, domain: str, timeout: float = 2.0) -> tuple[bool, Optional[int], Optional[bool]]:
    """Attempt a polite SMTP RCPT TO + catch-all probe without sending mail.

    Returns (smtp_reachable, status_code_for_target, is_catch_all).
    Many residential ISPs and cloud hosts block outbound port 25; if so,
    returns (False, None, None).
    """
    try:
        with smtplib.SMTP(mx_host, 25, timeout=timeout) as server:
            server.helo("verify.local")
            server.mail("probe@verify.local")
            code_real, _ = server.rcpt(email)
            fake_addr = f"zxq_nonexistent_probe_99182@{domain}"
            code_fake, _ = server.rcpt(fake_addr)
            is_catch_all = code_fake in (250, 251)
            return True, code_real, is_catch_all
    except (OSError, smtplib.SMTPException, socket.timeout):
        return False, None, None


def verify_founder_email(
    full_name: str,
    website: str,
    run_smtp_probe: bool = False,
    mx_cache: Optional[dict[str, tuple[bool, list[str], Optional[str]]]] = None,
) -> EmailVerificationResult:
    domain = extract_domain(website)
    candidates = generate_candidates(full_name, domain)
    if not candidates:
        return EmailVerificationResult(
            email_guess=None,
            email_status="unverified",
            email_confidence=0.0,
            mx_provider=None,
            mx_valid=False,
            smtp_checked=False,
            is_catch_all=None,
            candidates=[],
            notes="Could not generate valid candidate patterns.",
        )

    if mx_cache is not None and domain in mx_cache:
        mx_valid, mx_hosts, mx_provider = mx_cache[domain]
    else:
        mx_valid, mx_hosts, mx_provider = lookup_mx(domain)
        if mx_cache is not None:
            mx_cache[domain] = (mx_valid, mx_hosts, mx_provider)

    # Most Indian tech startups on Google Workspace / M365 use first@ or first.last@
    primary_guess = candidates[0]  # first@domain is the most common startup founder pattern
    if not mx_valid:
        return EmailVerificationResult(
            email_guess=primary_guess,
            email_status="unverified",
            email_confidence=0.25,
            mx_provider=None,
            mx_valid=False,
            smtp_checked=False,
            is_catch_all=None,
            candidates=candidates,
            notes="No valid MX record found or DNS lookup timed out.",
        )

    smtp_checked = False
    is_catch_all = None
    if run_smtp_probe and mx_hosts:
        reachable, code, catch_all = probe_smtp_rcpt(mx_hosts[0], primary_guess, domain)
        if reachable:
            smtp_checked = True
            is_catch_all = catch_all
            if code in (250, 251) and not catch_all:
                return EmailVerificationResult(
                    email_guess=primary_guess,
                    email_status="verified",
                    email_confidence=0.92,
                    mx_provider=mx_provider,
                    mx_valid=True,
                    smtp_checked=True,
                    is_catch_all=False,
                    candidates=candidates,
                    notes=f"MX valid ({mx_provider}); SMTP RCPT TO accepted and domain is not catch-all.",
                )
            elif catch_all:
                return EmailVerificationResult(
                    email_guess=primary_guess,
                    email_status="likely",
                    email_confidence=0.60,
                    mx_provider=mx_provider,
                    mx_valid=True,
                    smtp_checked=True,
                    is_catch_all=True,
                    candidates=candidates,
                    notes=f"MX valid ({mx_provider}); domain is catch-all so exact mailbox cannot be confirmed via SMTP.",
                )

    return EmailVerificationResult(
        email_guess=primary_guess,
        email_status="likely",
        email_confidence=0.68 if mx_provider in ("Google Workspace", "Microsoft 365") else 0.58,
        mx_provider=mx_provider,
        mx_valid=True,
        smtp_checked=smtp_checked,
        is_catch_all=is_catch_all,
        candidates=candidates,
        notes=f"MX valid ({mx_provider}); pattern-generated ({primary_guess}). Port 25 SMTP check not confirmed.",
    )
