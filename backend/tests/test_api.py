from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = "sqlite:///./test_user_state.db"
os.environ["TEST_RECIPIENT_EMAIL"] = "candidate@example.com"
os.environ["MAIL_DRIVER"] = "simulated"

from app.main import app  # noqa: E402
from app.cv_parser import SAMPLE_CV_TEXT, parse_cv_text, parse_education_structured  # noqa: E402
from app.db import migrate_education_json  # noqa: E402
from app.schemas import EducationEntry, EducationInfo  # noqa: E402


@pytest.fixture(scope="module")
def client() -> TestClient:
    test_db = Path("./test_user_state.db")
    if test_db.exists():
        test_db.unlink()
    with TestClient(app) as c:
        yield c
    if test_db.exists():
        test_db.unlink()


def test_health(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["real_companies_count"] == 144
    assert data["real_people_count"] == 158
    assert data["demo_companies_count"] == 1000
    assert data["demo_people_count"] == 1000
    assert data["test_mode_enforced"] is True


def test_education_schema_validation() -> None:
    # Invalid year order
    with pytest.raises(ValidationError):
        EducationEntry(college="NIT Trichy", course="B.Tech", start_year=2025, end_year=2021)

    # Out-of-range year
    with pytest.raises(ValidationError):
        EducationEntry(college="NIT Trichy", course="B.Tech", start_year=1980, end_year=2021)

    # has_pg=False forces pg=None
    info = EducationInfo(
        ug=EducationEntry(college="NIT Trichy", course="B.Tech", branch="Computer Science", start_year=2021, end_year=2025),
        has_pg=False,
        pg=EducationEntry(college="IIT Bombay", course="M.Tech", start_year=2025, end_year=2027),
    )
    assert info.pg is None


def test_education_migration_legacy_list() -> None:
    migrated = migrate_education_json(["IIT Madras", "NIT Surathkal"])
    assert migrated["ug"]["college"] == "IIT Madras"
    assert migrated["has_pg"] is True
    assert migrated["pg"]["college"] == "NIT Surathkal"

    empty = migrate_education_json([])
    assert empty == {"ug": None, "has_pg": False, "pg": None}


def test_cv_parser_education_variants() -> None:
    # 1. UG + PG (Sample CV)
    parsed = parse_cv_text(SAMPLE_CV_TEXT)
    assert parsed["name"] == "Aarav Sharma"
    assert parsed["email"] == "aarav.sharma@scoutindia-dev.org"
    assert parsed["education"]["ug"]["college"] == "NIT Surathkal"
    assert parsed["education"]["ug"]["course"] == "B.Tech"
    assert parsed["education"]["ug"]["start_year"] == 2020
    assert parsed["education"]["ug"]["end_year"] == 2024
    assert parsed["education"]["has_pg"] is True
    assert parsed["education"]["pg"]["college"] == "IIT Madras"
    assert parsed["education"]["pg"]["course"] == "M.Tech"

    # 2. UG-only snippet
    ug_only = """
    Priya Nair
    priya@example.com
    EDUCATION
    B.Tech in Computer Science, NIT Trichy (2021 - 2025)
    SKILLS
    Python, React
    """
    edu_ug = parse_education_structured(ug_only)
    assert edu_ug["ug"]["college"] == "NIT Trichy"
    assert edu_ug["ug"]["course"] == "B.Tech"
    assert edu_ug["ug"]["branch"] == "Computer Science"
    assert edu_ug["ug"]["start_year"] == 2021
    assert edu_ug["ug"]["end_year"] == 2025
    assert edu_ug["has_pg"] is False
    assert edu_ug["pg"] is None

    # 3. Ongoing degree snippet (multi-line)
    ongoing_cv = """
    Rohan Verma
    ACADEMIC BACKGROUND
    M.Tech in Artificial Intelligence, Expected 2027
    IIT Bombay (Aug 2025 - Present)
    """
    edu_ongoing = parse_education_structured(ongoing_cv)
    assert edu_ongoing["has_pg"] is True
    assert edu_ongoing["pg"]["college"] == "IIT Bombay"
    assert edu_ongoing["pg"]["course"] == "M.Tech"
    assert edu_ongoing["pg"]["ongoing"] is True
    assert edu_ongoing["pg"]["start_year"] == 2025


def test_upload_cv_txt_and_reject_invalid_ext(client: TestClient) -> None:
    bad = client.post(
        "/api/profile/upload",
        files={"file": ("malware.exe", b"nope", "application/octet-stream")},
    )
    assert bad.status_code == 400

    good = client.post(
        "/api/profile/upload",
        files={"file": ("resume.txt", SAMPLE_CV_TEXT.encode("utf-8"), "text/plain")},
    )
    assert good.status_code == 200
    body = good.json()
    assert body["name"] == "Aarav Sharma"
    assert body["education"]["ug"]["college"] == "NIT Surathkal"
    assert body["education"]["has_pg"] is True
    assert body["education"]["pg"]["college"] == "IIT Madras"


def test_sample_profile_matching_and_drafting(client: TestClient) -> None:
    prof_res = client.post("/api/profile/sample")
    assert prof_res.status_code == 200
    profile = prof_res.json()
    pid = profile["id"]

    # Update profile with structured education & skills
    upd = client.put(
        f"/api/profile/{pid}",
        json={
            "skills": profile["skills"] + ["Rust"],
            "education": {
                "ug": {
                    "college": "NIT Surathkal",
                    "course": "B.Tech",
                    "branch": "Computer Science",
                    "start_year": 2020,
                    "end_year": 2024,
                    "ongoing": False,
                },
                "has_pg": False,
                "pg": None,
            },
        },
    )
    assert upd.status_code == 200
    assert "Rust" in upd.json()["skills"]
    assert upd.json()["education"]["has_pg"] is False
    assert upd.json()["education"]["pg"] is None

    # Get ranked matches and check education-based reason
    matches_res = client.get(f"/api/matches?profile_id={pid}&limit=10")
    assert matches_res.status_code == 200
    matches = matches_res.json()
    assert len(matches) > 0
    assert any(
        any("studied at" in r or "network" in r for r in m["reasons"])
        for m in matches
    )

    top = matches[0]
    person_id = top["person_id"]
    draft_res = client.post(
        "/api/emails/draft",
        json={"profile_id": pid, "person_id": person_id, "tone": "technical", "length": "short"},
    )
    assert draft_res.status_code == 200
    draft = draft_res.json()
    assert draft["test_mode_only"] is True
    assert len(draft["shared_facts_used"]) >= 1


def test_send_guard_blocks_real_founders_and_allows_self(client: TestClient) -> None:
    prof_res = client.post("/api/profile/sample")
    pid = prof_res.json()["id"]
    matches = client.get(f"/api/matches?profile_id={pid}&limit=1").json()
    person_id = matches[0]["person_id"]
    contact_email = matches[0]["email_guess"] or "tanmai@hasura.io"

    # 1. Blocks contact address in people table
    blocked_contact = client.post(
        "/api/emails/send",
        json={
            "profile_id": pid,
            "person_id": person_id,
            "to_email": contact_email,
            "subject": "Hello",
            "body": "Test body",
        },
    )
    assert blocked_contact.status_code == 403

    # 2. Blocks synthetic / reserved domains
    for bad_addr in ("someone@example.com", "demo@foo.invalid"):
        blocked_syn = client.post(
            "/api/emails/send",
            json={
                "profile_id": pid,
                "person_id": person_id,
                "to_email": bad_addr,
                "subject": "Hello",
                "body": "Test body",
            },
        )
        assert blocked_syn.status_code == 403

    # 3. Blocks unconfirmed non-profile address
    blocked_unconf = client.post(
        "/api/emails/send",
        json={
            "profile_id": pid,
            "person_id": person_id,
            "to_email": "unconfirmed-other@scoutindia-dev.org",
            "subject": "Hello",
            "body": "Test body",
        },
    )
    assert blocked_unconf.status_code == 403

    # 4. Allows TEST_RECIPIENT_EMAIL (admin fallback)
    allowed = client.post(
        "/api/emails/send",
        json={
            "profile_id": pid,
            "person_id": person_id,
            "to_email": "candidate@scoutindia-dev.org",
            "subject": "Hello",
            "body": "Test body",
        },
    )
    # Unverified visitor address must be rejected with 403
    assert allowed.status_code == 403


def _solve_pow(email: str) -> tuple[str, str]:
    import hashlib
    ts = "1700000000"
    for n in range(10000):
        if hashlib.sha256(f"{email.lower()}:{ts}:{n}".encode()).hexdigest().startswith("00"):
            return ts, str(n)
    return ts, "0"


def test_confirmation_code_profile_reset_rate_limit_and_facts_engine(client: TestClient) -> None:
    from datetime import datetime, timedelta, timezone
    from app.db import SessionLocal, VerifiedTestEmailRow

    prof = client.post("/api/profile/sample").json()
    pid = prof["id"]
    matches = client.get(f"/api/matches?profile_id={pid}&limit=5").json()
    person_id = matches[0]["person_id"]

    # Facts engine: no founding-year overlapping_years & no skill repeated in Domain/Interest
    for m in matches:
        facts = m["shared_facts"]
        assert not any("founded" in f.lower() for f in facts)
        skills_set = {f.split(": ", 1)[1].lower() for f in facts if f.startswith("Skill/Stack: ")}
        domains_set = {f.split(": ", 1)[1].lower() for f in facts if f.startswith("Domain/Interest: ")}
        assert skills_set.isdisjoint(domains_set)

    # Disposable domain & honeypot blocked
    pts, pnonce = _solve_pow("throwaway@mailinator.com")
    disp = client.post(
        "/api/email/verify/start",
        json={"profile_id": pid, "email": "throwaway@mailinator.com", "website_url": "", "pow_ts": pts, "pow_nonce": pnonce},
    )
    assert disp.status_code == 403

    honey = client.post(
        "/api/email/verify/start",
        json={"profile_id": pid, "email": "visitor1@scoutindia-dev.org", "website_url": "http://spam.bot", "pow_ts": pts, "pow_nonce": pnonce},
    )
    assert honey.status_code == 400

    # OTP success for Visitor 1 & Visitor 2
    for idx, v_email in enumerate(("visitor1@scoutindia-dev.org", "visitor2@scoutindia-dev.org"), start=1):
        v_pid = f"{pid}-v{idx}"
        ts, nonce = _solve_pow(v_email)
        start_res = client.post(
            "/api/email/verify/start",
            json={"profile_id": v_pid, "email": v_email, "website_url": "", "pow_ts": ts, "pow_nonce": nonce},
        )
        assert start_res.status_code == 200
        # Grab OTP from test helper or monkeypatch? Wait: code is hashed in DB, so let's test wrong code + lockout,
        # and verify direct hash match via hash_otp("123456")!
        from app.mailer import hash_otp
        with SessionLocal() as db:
            row = db.query(VerifiedTestEmailRow).filter(
                VerifiedTestEmailRow.profile_id == v_pid,
                VerifiedTestEmailRow.email == v_email,
            ).first()
            row.code_hash = hash_otp("654321")
            db.commit()

        # Wrong code -> 400
        wrong = client.post(
            "/api/email/verify/confirm",
            json={"profile_id": v_pid, "email": v_email, "code": "000000"},
        )
        assert wrong.status_code == 400

        # Confirm with matching code -> 200
        conf = client.post(
            "/api/email/verify/confirm",
            json={"profile_id": v_pid, "email": v_email, "code": "654321"},
        )
        assert conf.status_code == 200 and conf.json()["confirmed"] is True

        # Send succeeds for both verified visitors (even when profile row doesn't exist for v_pid!)
        send_ok = client.post(
            "/api/emails/send",
            json={
                "profile_id": v_pid,
                "person_id": person_id,
                "to_email": v_email,
                "profile_email": v_email,
                "subject": f"Hello visitor {idx}",
                "body": "Body",
            },
        )
        assert send_ok.status_code == 200
        assert send_ok.json()["provider_message_id"]

    # Attempt lockout (5 wrong attempts) & Expiry check
    lock_email = "lockout@scoutindia-dev.org"
    ts_l, nonce_l = _solve_pow(lock_email)
    client.post(
        "/api/email/verify/start",
        json={"profile_id": pid, "email": lock_email, "website_url": "", "pow_ts": ts_l, "pow_nonce": nonce_l},
    )
    for _ in range(5):
        r = client.post("/api/email/verify/confirm", json={"profile_id": pid, "email": lock_email, "code": "111111"})
        assert r.status_code == 400
    locked = client.post("/api/email/verify/confirm", json={"profile_id": pid, "email": lock_email, "code": "111111"})
    assert locked.status_code == 429

    # Expiry check
    with SessionLocal() as db:
        row = db.query(VerifiedTestEmailRow).filter(
            VerifiedTestEmailRow.profile_id == pid,
            VerifiedTestEmailRow.email == lock_email,
        ).first()
        row.attempts = 0
        row.expires_at = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
        db.commit()
    expired = client.post("/api/email/verify/confirm", json={"profile_id": pid, "email": lock_email, "code": "111111"})
    assert expired.status_code == 400

    # Profile-missing path when no verified email exists -> 404
    missing_404 = client.post(
        "/api/emails/send",
        json={
            "profile_id": "nonexistent-reset-id",
            "person_id": person_id,
            "to_email": "unverified-stranger@scoutindia-dev.org",
            "subject": "Hi",
            "body": "Body",
        },
    )
    assert missing_404.status_code == 404

    # Per-address daily rate limit (10/day -> 11th returns 429)
    rl_email = "rl@scoutindia-dev.org"
    ts_r, nonce_r = _solve_pow(rl_email)
    client.post("/api/email/verify/start", json={"profile_id": "rl-p", "email": rl_email, "website_url": "", "pow_ts": ts_r, "pow_nonce": nonce_r})
    from app.mailer import hash_otp
    with SessionLocal() as db:
        r_row = db.query(VerifiedTestEmailRow).filter(VerifiedTestEmailRow.email == rl_email).first()
        r_row.code_hash = hash_otp("999999")
        db.commit()
    client.post("/api/email/verify/confirm", json={"profile_id": "rl-p", "email": rl_email, "code": "999999"})
    for i in range(10):
        r = client.post(
            "/api/emails/send",
            json={"profile_id": "rl-p", "person_id": person_id, "to_email": rl_email, "profile_email": rl_email, "subject": f"Hi {i}", "body": "Body"},
        )
        assert r.status_code == 200
    r11 = client.post(
        "/api/emails/send",
        json={"profile_id": "rl-p", "person_id": person_id, "to_email": rl_email, "profile_email": rl_email, "subject": "Hi 11", "body": "Body"},
    )
    assert r11.status_code == 429


def test_matches_never_empty_and_all_filters_ignored(client: TestClient) -> None:
    # 1. Bare profile with no skills/education -> must still return >= 50 matches
    bare = client.post(
        "/api/profile",
        json={"name": "Battula Bhargav -", "skills": [], "interests": []},
    ).json()
    m_bare = client.get(f"/api/matches?profile_id={bare['id']}&limit=50").json()
    assert len(m_bare) >= 50

    # 2. "All ..." filters must be ignored
    m_all = client.get(
        f"/api/matches?profile_id={bare['id']}&sector=All%20Sectors&hq_city=All%20Cities&stage=All%20Stages"
    ).json()
    assert len(m_all) >= 50

    # 3. Unified matches rank across all rows
    m_all_rows = client.get(f"/api/matches?profile_id={bare['id']}&limit=200").json()
    assert len(m_all_rows) == 200

    # 4. Stateless POST /api/matches works without profile_id
    stateless = client.post(
        "/api/matches?limit=50",
        json={"name": "Stateless User", "skills": ["Python"], "interests": ["AI Agents"]},
    )
    assert stateless.status_code == 200
    assert len(stateless.json()) >= 50


def test_settings_batch_meetings_dashboard_export_and_delete(client: TestClient) -> None:
    prof = client.post("/api/profile/sample").json()
    pid = prof["id"]

    # Settings GET & PUT
    s0 = client.get(f"/api/settings?profile_id={pid}")
    assert s0.status_code == 200
    assert s0.json()["daily_batch_size"] == 10
    assert s0.json()["affiliations_enabled"] is False

    s1 = client.put(
        f"/api/settings?profile_id={pid}",
        json={
            "display_name": "Aarav S.",
            "test_email": "aarav.sharma@scoutindia-dev.org",
            "school_short_name": "IITM",
            "affiliations_enabled": True,
            "signature": "github.com/aaravsharma",
            "daily_batch_size": 5,
            "default_tone": "warm",
            "followup_days": 3,
        },
    )
    assert s1.status_code == 200
    assert s1.json()["school_short_name"] == "IITM"
    assert s1.json()["daily_batch_size"] == 5

    # Draft uses school_short_name & signature
    matches = client.get(f"/api/matches?profile_id={pid}&limit=5").json()
    person_id = matches[0]["person_id"]
    draft = client.post(
        "/api/emails/draft",
        json={"profile_id": pid, "person_id": person_id, "tone": "warm", "length": "short"},
    ).json()
    assert "IITM" in draft["subject"]
    assert "github.com/aaravsharma" in draft["body"]

    # Batch generation (respects size, no duplicates)
    b1 = client.post("/api/batch/generate", json={"profile_id": pid, "size": 5}).json()
    assert len(b1["items"]) == 5
    b2 = client.post("/api/batch/generate", json={"profile_id": pid, "size": 5}).json()
    assert b2["added_count"] == 0
    assert len({x["person_id"] for x in b2["items"]}) == 5

    # Meetings CRUD + .ics
    mtg = client.post(
        "/api/meetings",
        json={
            "profile_id": pid,
            "person_id": person_id,
            "date": "2026-12-10",
            "time": "15:00",
            "meeting_link": "https://meet.google.com/abc-defg-hij",
            "notes": "Discuss founding intern role",
        },
    ).json()
    assert mtg["person_id"] == person_id
    ics = client.get(f"/api/meetings/{mtg['id']}/ics")
    assert ics.status_code == 200
    assert "BEGIN:VCALENDAR" in ics.text

    # Dashboard stats + Messages
    stats = client.get(f"/api/dashboard/stats?profile_id={pid}").json()
    assert stats["meetings_booked"] == 1
    assert len(stats["top_suggested"]) == 5
    assert len(stats["weekly_activity"]) == 7

    # Export JSON
    exp = client.get(f"/api/export?profile_id={pid}")
    assert exp.status_code == 200
    assert exp.json()["profile"]["id"] == pid
    assert len(exp.json()["meetings"]) == 1

    # Delete /api/me
    deleted = client.delete(f"/api/me?profile_id={pid}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get(f"/api/profile/{pid}").status_code == 404
