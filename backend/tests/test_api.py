from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = "sqlite:///./test_user_state.db"
os.environ["TEST_RECIPIENT_EMAIL"] = "candidate@example.com"

from app.main import app  # noqa: E402
from app.cv_parser import SAMPLE_CV_TEXT, parse_cv_text  # noqa: E402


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
    assert data["companies_count"] >= 60
    assert data["people_count"] >= 60
    assert data["test_mode_enforced"] is True


def test_cv_parser_extracts_facts() -> None:
    parsed = parse_cv_text(SAMPLE_CV_TEXT)
    assert parsed["name"] == "Aarav Sharma"
    assert parsed["email"] == "aarav.sharma@example.com"
    assert "IIT Madras" in parsed["education"]
    assert "Razorpay" in parsed["past_companies"]
    assert "Python" in parsed["skills"]
    assert "AI Agents" in parsed["interests"]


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
    assert "IIT Madras" in body["education"]


def test_sample_profile_matching_and_drafting(client: TestClient) -> None:
    prof_res = client.post("/api/profile/sample")
    assert prof_res.status_code == 200
    profile = prof_res.json()
    pid = profile["id"]

    # Update profile
    upd = client.put(f"/api/profile/{pid}", json={"skills": profile["skills"] + ["Rust"]})
    assert upd.status_code == 200
    assert "Rust" in upd.json()["skills"]

    # Get ranked matches
    matches_res = client.get(f"/api/matches?profile_id={pid}&limit=10")
    assert matches_res.status_code == 200
    matches = matches_res.json()
    assert len(matches) > 0
    top = matches[0]
    assert 12 <= top["score"] <= 99
    assert len(top["reasons"]) >= 1

    # Filter by sector
    fintech_res = client.get(f"/api/matches?profile_id={pid}&sector=Fintech")
    assert fintech_res.status_code == 200
    assert all(m["company"]["sector"] == "Fintech" for m in fintech_res.json())

    # Person detail
    person_id = top["person_id"]
    p_res = client.get(f"/api/people/{person_id}")
    assert p_res.status_code == 200
    assert p_res.json()["id"] == person_id

    # Draft grounded email
    draft_res = client.post(
        "/api/emails/draft",
        json={"profile_id": pid, "person_id": person_id, "tone": "technical", "length": "short"},
    )
    assert draft_res.status_code == 200
    draft = draft_res.json()
    assert draft["test_mode_only"] is True
    assert len(draft["shared_facts_used"]) >= 1
    assert top["company"]["name"] in draft["body"]


def test_send_guard_blocks_real_founders_and_allows_self(client: TestClient) -> None:
    prof_res = client.post("/api/profile/sample")
    pid = prof_res.json()["id"]
    matches = client.get(f"/api/matches?profile_id={pid}&limit=1").json()
    person_id = matches[0]["person_id"]

    # Attempt to send to a real founder address -> MUST be blocked (403)
    blocked = client.post(
        "/api/emails/send",
        json={
            "profile_id": pid,
            "person_id": person_id,
            "to_email": "founder@razorpay.com",
            "subject": "Hello",
            "body": "Test body",
        },
    )
    assert blocked.status_code == 403
    assert "Test-mode safeguard blocked" in blocked.json()["detail"]

    # Send to user's own profile email -> allowed (simulated mode)
    allowed = client.post(
        "/api/emails/send",
        json={
            "profile_id": pid,
            "person_id": person_id,
            "to_email": "aarav.sharma@example.com",
            "subject": "Hello",
            "body": "Test body",
        },
    )
    assert allowed.status_code == 200
    assert allowed.json()["delivered"] is True
    assert allowed.json()["mode"] == "simulated"

    # Outreach row should now exist as Sent
    outreach_list = client.get(f"/api/outreach?profile_id={pid}").json()
    assert len(outreach_list) == 1
    oid = outreach_list[0]["id"]
    assert outreach_list[0]["status"] == "Sent"

    # Update outreach status
    patched = client.patch(
        f"/api/outreach/{oid}",
        json={"status": "Opened/Replied", "notes": "Replied asking for GitHub links"},
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "Opened/Replied"
    assert "GitHub" in patched.json()["notes"]
