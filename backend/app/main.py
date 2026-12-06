from __future__ import annotations

import json
import logging
import random
import time
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from .config import settings
from .cv_parser import SAMPLE_CV_TEXT, extract_text_from_file, parse_cv_text
from .db import (
    BatchItemRow,
    MeetingRow,
    OutreachRow,
    ProfileRow,
    UserSettingsRow,
    VerifiedTestEmailRow,
    fetch_all_people_with_companies,
    fetch_person_by_id,
    get_seed_counts,
    get_tier_counts,
    get_user_db,
    init_user_db,
    migrate_education_json,
    now_iso,
)
from .drafter import draft_grounded_email
from .mailer import (
    MailValidationError,
    SendGuardError,
    hash_otp,
    send_test_email,
    send_verification_code_email,
    verify_pow,
)
from .matcher import rank_matches
from .schemas import (
    BatchGenerateRequest,
    BatchGenerateResponse,
    DashboardStatsOut,
    EmailDraftRequest,
    EmailDraftResponse,
    EmailSendRequest,
    EmailSendResponse,
    HealthResponse,
    MatchItem,
    MeetingCreate,
    MeetingOut,
    MeetingUpdate,
    MessageThreadOut,
    OutreachCreate,
    OutreachOut,
    OutreachUpdate,
    PersonDetail,
    ProfileCreate,
    ProfileOut,
    ProfileUpdate,
    TestAddressConfirm,
    TestAddressCreate,
    TestAddressOut,
    UserSettingsIn,
    UserSettingsOut,
    VerifyConfirmRequest,
    VerifyStartRequest,
    WeeklyPoint,
)

limiter = Limiter(key_func=get_remote_address, default_limits=[f"{settings.RATE_LIMIT_PER_MINUTE}/minute"])

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="Cold-emailing & founder-matching API for Indian startups (Test-mode safeguarded).",
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_user_db()


def _profile_row_to_dict(row: ProfileRow) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "email": row.email,
        "headline": row.headline,
        "education": migrate_education_json(row.education_json),
        "past_companies": json.loads(row.past_companies_json),
        "skills": json.loads(row.skills_json),
        "interests": json.loads(row.interests_json),
        "target_roles": json.loads(row.target_roles_json),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def _outreach_row_to_dict(row: OutreachRow) -> dict:
    return {
        "id": row.id,
        "profile_id": row.profile_id,
        "person_id": row.person_id,
        "person_name": row.person_name,
        "person_role": row.person_role,
        "company_name": row.company_name,
        "company_sector": row.company_sector,
        "status": row.status,
        "subject": row.subject,
        "body": row.body,
        "notes": row.notes,
        "followup_date": row.followup_date,
        "provider_message_id": row.provider_message_id,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    c_cnt, p_cnt = get_seed_counts()
    tiers = get_tier_counts()
    dialect = "postgresql" if settings.DATABASE_URL.startswith("postgresql") else "sqlite"
    return HealthResponse(
        status="ok",
        companies_count=c_cnt,
        people_count=p_cnt,
        real_companies_count=tiers["real_companies"],
        real_people_count=tiers["real_people"],
        demo_companies_count=tiers["demo_companies"],
        demo_people_count=tiers["demo_people"],
        test_mode_enforced=True,
        user_db_dialect=dialect,
        mail_driver=settings.MAIL_DRIVER,
    )


def _create_profile_row(db: Session, data: dict) -> ProfileOut:
    ts = now_iso()
    row = ProfileRow(
        id=str(uuid.uuid4())[:12],
        name=data["name"],
        email=data.get("email"),
        headline=data.get("headline"),
        education_json=json.dumps(migrate_education_json(data.get("education"))),
        past_companies_json=json.dumps(data.get("past_companies", [])),
        skills_json=json.dumps(data.get("skills", [])),
        interests_json=json.dumps(data.get("interests", [])),
        target_roles_json=json.dumps(data.get("target_roles", ["Founding Engineer", "Full-Stack Intern"])),
        raw_text=data.get("raw_text"),
        created_at=ts,
        updated_at=ts,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return ProfileOut(**_profile_row_to_dict(row))


@app.post("/api/profile/upload", response_model=ProfileOut)
@limiter.limit("20/minute")
async def upload_profile_cv(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_user_db),
) -> ProfileOut:
    filename = file.filename or "resume.txt"
    if not any(filename.lower().endswith(ext) for ext in (".pdf", ".docx", ".txt")):
        raise HTTPException(status_code=400, detail="Unsupported file type. Upload a PDF, DOCX, or TXT resume.")

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File too large. Max size is {settings.MAX_UPLOAD_MB} MB.")
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        text = extract_text_from_file(filename, content)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse resume file: {exc}") from exc

    parsed = parse_cv_text(text)
    return _create_profile_row(db, parsed)


@app.post("/api/profile/sample", response_model=ProfileOut)
@limiter.limit("30/minute")
def create_sample_profile(request: Request, db: Session = Depends(get_user_db)) -> ProfileOut:
    parsed = parse_cv_text(SAMPLE_CV_TEXT)
    return _create_profile_row(db, parsed)


@app.post("/api/profile", response_model=ProfileOut)
@limiter.limit("30/minute")
def create_profile_manual(
    request: Request,
    payload: ProfileCreate,
    db: Session = Depends(get_user_db),
) -> ProfileOut:
    return _create_profile_row(db, payload.model_dump())


@app.get("/api/profile/{profile_id}", response_model=ProfileOut)
def get_profile(profile_id: str, db: Session = Depends(get_user_db)) -> ProfileOut:
    row = db.query(ProfileRow).filter(ProfileRow.id == profile_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return ProfileOut(**_profile_row_to_dict(row))


@app.put("/api/profile/{profile_id}", response_model=ProfileOut)
def update_profile(
    profile_id: str,
    payload: ProfileUpdate,
    db: Session = Depends(get_user_db),
) -> ProfileOut:
    row = db.query(ProfileRow).filter(ProfileRow.id == profile_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Profile not found.")

    if payload.name is not None:
        row.name = payload.name
    if payload.email is not None:
        row.email = payload.email
    if payload.headline is not None:
        row.headline = payload.headline
    if payload.education is not None:
        row.education_json = json.dumps(payload.education.model_dump())
    if payload.past_companies is not None:
        row.past_companies_json = json.dumps(payload.past_companies)
    if payload.skills is not None:
        row.skills_json = json.dumps(payload.skills)
    if payload.interests is not None:
        row.interests_json = json.dumps(payload.interests)
    if payload.target_roles is not None:
        row.target_roles_json = json.dumps(payload.target_roles)
    row.updated_at = now_iso()

    db.commit()
    db.refresh(row)
    return ProfileOut(**_profile_row_to_dict(row))


logger = logging.getLogger("scoutindia.api")


@app.get("/api/matches", response_model=list[MatchItem])
def get_matches(
    profile_id: str = Query(...),
    sector: Optional[str] = Query(default=None),
    hq_city: Optional[str] = Query(default=None),
    stage: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_user_db),
) -> list[MatchItem]:
    row = db.query(ProfileRow).filter(ProfileRow.id == profile_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Profile not found.")
    profile_dict = _profile_row_to_dict(row)
    candidates = fetch_all_people_with_companies(
        sector=sector,
        hq_city=hq_city,
        stage=stage,
        include_synthetic=True,
    )
    ranked = rank_matches(profile_dict, candidates, limit=limit)
    logger.info(
        "GET /api/matches profile_id=%s filters=(%s,%s,%s) candidates=%d results=%d",
        profile_id,
        sector,
        hq_city,
        stage,
        len(candidates),
        len(ranked),
    )
    return [MatchItem(**m) for m in ranked]


@app.post("/api/matches", response_model=list[MatchItem])
def post_matches_stateless(
    payload: ProfileCreate,
    sector: Optional[str] = Query(default=None),
    hq_city: Optional[str] = Query(default=None),
    stage: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[MatchItem]:
    """Stateless match endpoint accepting profile JSON directly (resilient across serverless containers)."""
    profile_dict = payload.model_dump()
    candidates = fetch_all_people_with_companies(
        sector=sector,
        hq_city=hq_city,
        stage=stage,
        include_synthetic=True,
    )
    ranked = rank_matches(profile_dict, candidates, limit=limit)
    logger.info(
        "POST /api/matches name=%s filters=(%s,%s,%s) candidates=%d results=%d",
        payload.name,
        sector,
        hq_city,
        stage,
        len(candidates),
        len(ranked),
    )
    return [MatchItem(**m) for m in ranked]


@app.get("/api/people/{person_id}", response_model=PersonDetail)
def get_person(person_id: str) -> PersonDetail:
    person = fetch_person_by_id(person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")
    return PersonDetail(**person)


@app.post("/api/emails/draft", response_model=EmailDraftResponse)
@limiter.limit("40/minute")
def draft_email(
    request: Request,
    payload: EmailDraftRequest,
    db: Session = Depends(get_user_db),
) -> EmailDraftResponse:
    row = db.query(ProfileRow).filter(ProfileRow.id == payload.profile_id).first()
    if not row:
        if payload.profile is not None:
            now = now_iso()
            row = ProfileRow(
                id=payload.profile_id,
                name=payload.profile.name,
                email=payload.profile.email,
                headline=payload.profile.headline,
                education_json=json.dumps(
                    migrate_education_json(payload.profile.education.model_dump())
                ),
                past_companies_json=json.dumps(payload.profile.past_companies),
                skills_json=json.dumps(payload.profile.skills),
                interests_json=json.dumps(payload.profile.interests),
                target_roles_json=json.dumps(payload.profile.target_roles),
                raw_text=payload.profile.raw_text,
                created_at=now,
                updated_at=now,
            )
            db.add(row)
            db.commit()
            db.refresh(row)
        else:
            raise HTTPException(status_code=404, detail="Profile not found.")
    person = fetch_person_by_id(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")

    user_settings = db.query(UserSettingsRow).filter(UserSettingsRow.profile_id == payload.profile_id).first()
    draft = draft_grounded_email(
        _profile_row_to_dict(row),
        person,
        tone=payload.tone,
        length=payload.length,
        school_short_name=user_settings.school_short_name if user_settings else None,
        signature=user_settings.signature if user_settings else None,
    )
    return EmailDraftResponse(**draft)


_SEND_BY_EMAIL_DAY: dict[str, list[float]] = defaultdict(list)
_GLOBAL_SENDS_DAY: list[float] = []
_OTP_BY_EMAIL_HR: dict[str, list[float]] = defaultdict(list)
_OTP_BY_IP_HR: dict[str, list[float]] = defaultdict(list)

MAX_SENDS_PER_EMAIL_PER_DAY = 10
MAX_OTP_PER_EMAIL_PER_HOUR = 3
MAX_OTP_PER_IP_PER_HOUR = 10
MAX_OTP_ATTEMPTS = 5
OTP_TTL_SECONDS = 600


def _enforce_send_limits(recipient_email: str) -> None:
    now = time.time()
    day_cutoff = now - 86400.0

    # Global daily cap
    global _GLOBAL_SENDS_DAY
    _GLOBAL_SENDS_DAY = [ts for ts in _GLOBAL_SENDS_DAY if ts >= day_cutoff]
    if len(_GLOBAL_SENDS_DAY) >= settings.GLOBAL_DAILY_SEND_CAP:
        raise HTTPException(
            status_code=429,
            detail="Daily limit reached, try tomorrow.",
        )

    # Per-verified-address daily cap (10/day)
    key = recipient_email.strip().lower()
    recent_email = [ts for ts in _SEND_BY_EMAIL_DAY[key] if ts >= day_cutoff]
    if len(recent_email) >= MAX_SENDS_PER_EMAIL_PER_DAY:
        raise HTTPException(
            status_code=429,
            detail=f"Daily limit reached ({MAX_SENDS_PER_EMAIL_PER_DAY} sends/day per address), try tomorrow.",
        )
    recent_email.append(now)
    _SEND_BY_EMAIL_DAY[key] = recent_email
    _GLOBAL_SENDS_DAY.append(now)


def _enforce_otp_rate_limits(email: str, client_ip: str) -> None:
    now = time.time()
    hr_cutoff = now - 3600.0
    e_key = email.strip().lower()
    e_recent = [ts for ts in _OTP_BY_EMAIL_HR[e_key] if ts >= hr_cutoff]
    if len(e_recent) >= MAX_OTP_PER_EMAIL_PER_HOUR:
        raise HTTPException(
            status_code=429,
            detail="Too many verification codes requested for this email. Try again in an hour.",
        )
    ip_recent = [ts for ts in _OTP_BY_IP_HR[client_ip] if ts >= hr_cutoff]
    if len(ip_recent) >= MAX_OTP_PER_IP_PER_HOUR:
        raise HTTPException(
            status_code=429,
            detail="Too many verification requests from this IP. Try again later.",
        )
    e_recent.append(now)
    ip_recent.append(now)
    _OTP_BY_EMAIL_HR[e_key] = e_recent
    _OTP_BY_IP_HR[client_ip] = ip_recent


@app.post("/api/emails/send", response_model=EmailSendResponse)
def send_email_test_only(
    request: Request,
    payload: EmailSendRequest,
    db: Session = Depends(get_user_db),
) -> EmailSendResponse:
    person = fetch_person_by_id(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Contact not found.")

    row = db.query(ProfileRow).filter(ProfileRow.id == payload.profile_id).first()
    # Confirmed verified addresses for this profile OR matching target (survives profile recreation)
    confirmed_rows = (
        db.query(VerifiedTestEmailRow)
        .filter(
            VerifiedTestEmailRow.confirmed == True,  # noqa: E712
            (
                (VerifiedTestEmailRow.profile_id == payload.profile_id)
                | (VerifiedTestEmailRow.email == payload.to_email.strip().lower())
            ),
        )
        .all()
    )
    confirmed_emails = [r.email for r in confirmed_rows]

    profile_email = (row.email if row else None) or payload.profile_email
    if not row and not profile_email and not confirmed_emails:
        raise HTTPException(
            status_code=404,
            detail="Profile not found — please re-save your profile and verify your email.",
        )

    candidate_name = (row.name if row else None) or payload.sender_name or "Candidate"
    candidate_details = f"Candidate: {candidate_name}"
    if profile_email:
        candidate_details += f" ({profile_email})"
    candidate_details += f"\nIntended Contact: {person['name']} — {person['role']}, {person['company']['name']}"

    # Enforce allowlist & blocklist BEFORE consuming rate limit
    try:
        from .mailer import validate_test_recipient
        verified_target = validate_test_recipient(payload.to_email, confirmed_emails=confirmed_emails)
    except MailValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except SendGuardError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    _enforce_send_limits(verified_target)

    try:
        res = send_test_email(
            to_email=verified_target,
            profile_email=profile_email,
            subject=payload.subject,
            body=payload.body,
            confirmed_emails=confirmed_emails,
            sender_name=candidate_name,
            candidate_details=candidate_details,
        )
    except MailValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except SendGuardError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Mail delivery failed: {exc}") from exc

    # Automatically record or update outreach item to "Sent" with provider_message_id
    existing = (
        db.query(OutreachRow)
        .filter(OutreachRow.profile_id == payload.profile_id, OutreachRow.person_id == payload.person_id)
        .first()
    )
    ts = now_iso()
    if existing:
        existing.status = "Sent"
        existing.subject = payload.subject
        existing.body = payload.body
        existing.provider_message_id = str(res.get("provider_message_id") or "")
        existing.updated_at = ts
    else:
        db.add(
            OutreachRow(
                id=str(uuid.uuid4())[:12],
                profile_id=payload.profile_id,
                person_id=payload.person_id,
                person_name=person["name"],
                person_role=person["role"],
                company_name=person["company"]["name"],
                company_sector=person["company"]["sector"],
                status="Sent",
                subject=payload.subject,
                body=payload.body,
                notes=f"Sent to {res['recipient']}",
                provider_message_id=str(res.get("provider_message_id") or ""),
                created_at=ts,
                updated_at=ts,
            )
        )
    db.commit()
    return EmailSendResponse(**res)


@app.get("/api/test-addresses", response_model=list[TestAddressOut])
def list_test_addresses(
    profile_id: str = Query(...),
    db: Session = Depends(get_user_db),
) -> list[TestAddressOut]:
    rows = (
        db.query(VerifiedTestEmailRow)
        .filter(VerifiedTestEmailRow.profile_id == profile_id)
        .order_by(VerifiedTestEmailRow.created_at.desc())
        .all()
    )
    return [
        TestAddressOut(
            id=r.id,
            profile_id=r.profile_id,
            email=r.email,
            confirmed=bool(r.confirmed),
            created_at=r.created_at,
            confirmed_at=r.confirmed_at,
        )
        for r in rows
    ]


def _start_otp_flow(
    profile_id: str,
    email: str,
    client_ip: str,
    db: Session,
) -> TestAddressOut:
    clean_email = email.strip().lower()
    _enforce_otp_rate_limits(clean_email, client_ip)
    code = f"{random.randint(100000, 999999)}"
    try:
        send_verification_code_email(clean_email, code)
    except MailValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except SendGuardError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to send verification code: {exc}") from exc

    ts = now_iso()
    exp = (datetime.now(timezone.utc) + timedelta(seconds=OTP_TTL_SECONDS)).isoformat()
    c_hash = hash_otp(code)

    existing = (
        db.query(VerifiedTestEmailRow)
        .filter(
            VerifiedTestEmailRow.profile_id == profile_id,
            VerifiedTestEmailRow.email == clean_email,
        )
        .first()
    )
    if existing:
        existing.code = ""
        existing.code_hash = c_hash
        existing.expires_at = exp
        existing.attempts = 0
        existing.confirmed = False
        existing.confirmed_at = None
        db.commit()
        db.refresh(existing)
        row = existing
    else:
        row = VerifiedTestEmailRow(
            id=str(uuid.uuid4())[:12],
            profile_id=profile_id,
            email=clean_email,
            code="",
            code_hash=c_hash,
            expires_at=exp,
            attempts=0,
            confirmed=False,
            created_at=ts,
            confirmed_at=None,
        )
        db.add(row)
        db.commit()
        db.refresh(row)

    return TestAddressOut(
        id=row.id,
        profile_id=row.profile_id,
        email=row.email,
        confirmed=bool(row.confirmed),
        created_at=row.created_at,
        confirmed_at=row.confirmed_at,
    )


def _confirm_otp_flow(profile_id: str, email: str, code: str, db: Session) -> TestAddressOut:
    clean_email = email.strip().lower()
    row = (
        db.query(VerifiedTestEmailRow)
        .filter(
            VerifiedTestEmailRow.profile_id == profile_id,
            VerifiedTestEmailRow.email == clean_email,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Verification request not found. Request a new code.")

    if row.attempts >= MAX_OTP_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many wrong attempts. Request a new verification code.")

    if row.expires_at:
        try:
            exp_dt = datetime.fromisoformat(row.expires_at)
            if datetime.now(timezone.utc) > exp_dt:
                raise HTTPException(status_code=400, detail="Verification code expired. Request a new code.")
        except ValueError:
            pass

    if row.code_hash != hash_otp(code):
        row.attempts = int(row.attempts or 0) + 1
        db.commit()
        remaining = max(0, MAX_OTP_ATTEMPTS - row.attempts)
        raise HTTPException(
            status_code=400,
            detail=f"Invalid 6-digit verification code. {remaining} attempt(s) remaining.",
        )

    row.confirmed = True
    row.confirmed_at = now_iso()
    db.commit()
    db.refresh(row)
    return TestAddressOut(
        id=row.id,
        profile_id=row.profile_id,
        email=row.email,
        confirmed=bool(row.confirmed),
        created_at=row.created_at,
        confirmed_at=row.confirmed_at,
    )


@app.post("/api/email/verify/start", response_model=TestAddressOut)
def verify_email_start(
    request: Request,
    payload: VerifyStartRequest,
    db: Session = Depends(get_user_db),
) -> TestAddressOut:
    if payload.website_url.strip():
        raise HTTPException(status_code=400, detail="Bot check failed.")
    if not verify_pow(payload.email, payload.pow_ts, payload.pow_nonce):
        raise HTTPException(status_code=400, detail="Invalid proof-of-work challenge.")
    client_ip = get_remote_address(request)
    return _start_otp_flow(payload.profile_id, payload.email, client_ip, db)


@app.post("/api/email/verify/confirm", response_model=TestAddressOut)
def verify_email_confirm(
    payload: VerifyConfirmRequest,
    db: Session = Depends(get_user_db),
) -> TestAddressOut:
    return _confirm_otp_flow(payload.profile_id, payload.email, payload.code, db)


@app.post("/api/test-addresses", response_model=TestAddressOut)
def add_test_address(
    request: Request,
    payload: TestAddressCreate,
    db: Session = Depends(get_user_db),
) -> TestAddressOut:
    client_ip = get_remote_address(request)
    return _start_otp_flow(payload.profile_id, payload.email, client_ip, db)


@app.post("/api/test-addresses/confirm", response_model=TestAddressOut)
def confirm_test_address(
    payload: TestAddressConfirm,
    db: Session = Depends(get_user_db),
) -> TestAddressOut:
    return _confirm_otp_flow(payload.profile_id, payload.email, payload.code, db)


@app.delete("/api/test-addresses/{address_id}")
def delete_test_address(address_id: str, db: Session = Depends(get_user_db)) -> dict[str, bool]:
    row = db.query(VerifiedTestEmailRow).filter(VerifiedTestEmailRow.id == address_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Test address not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@app.get("/api/outreach", response_model=list[OutreachOut])
def list_outreach(
    profile_id: str = Query(...),
    db: Session = Depends(get_user_db),
) -> list[OutreachOut]:
    rows = (
        db.query(OutreachRow)
        .filter(OutreachRow.profile_id == profile_id)
        .order_by(OutreachRow.updated_at.desc())
        .all()
    )
    return [OutreachOut(**_outreach_row_to_dict(r)) for r in rows]


@app.post("/api/outreach", response_model=OutreachOut)
def create_outreach(
    payload: OutreachCreate,
    db: Session = Depends(get_user_db),
) -> OutreachOut:
    person = fetch_person_by_id(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")

    existing = (
        db.query(OutreachRow)
        .filter(OutreachRow.profile_id == payload.profile_id, OutreachRow.person_id == payload.person_id)
        .first()
    )
    ts = now_iso()
    if existing:
        existing.status = payload.status
        if payload.subject is not None:
            existing.subject = payload.subject
        if payload.body is not None:
            existing.body = payload.body
        if payload.notes:
            existing.notes = payload.notes
        existing.updated_at = ts
        db.commit()
        db.refresh(existing)
        return OutreachOut(**_outreach_row_to_dict(existing))

    row = OutreachRow(
        id=str(uuid.uuid4())[:12],
        profile_id=payload.profile_id,
        person_id=payload.person_id,
        person_name=person["name"],
        person_role=person["role"],
        company_name=person["company"]["name"],
        company_sector=person["company"]["sector"],
        status=payload.status,
        subject=payload.subject,
        body=payload.body,
        notes=payload.notes,
        created_at=ts,
        updated_at=ts,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return OutreachOut(**_outreach_row_to_dict(row))


@app.patch("/api/outreach/{outreach_id}", response_model=OutreachOut)
def update_outreach(
    outreach_id: str,
    payload: OutreachUpdate,
    db: Session = Depends(get_user_db),
) -> OutreachOut:
    row = db.query(OutreachRow).filter(OutreachRow.id == outreach_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Outreach item not found.")

    if payload.status is not None:
        row.status = payload.status
    if payload.subject is not None:
        row.subject = payload.subject
    if payload.body is not None:
        row.body = payload.body
    if payload.notes is not None:
        row.notes = payload.notes
    if payload.followup_date is not None:
        row.followup_date = payload.followup_date
    row.updated_at = now_iso()

    db.commit()
    db.refresh(row)
    return OutreachOut(**_outreach_row_to_dict(row))


# --- Settings, Dashboard, Batch, Messages, Meetings, Export, Delete ---

def _get_or_init_settings(db: Session, profile_id: str) -> UserSettingsRow:
    row = db.query(UserSettingsRow).filter(UserSettingsRow.profile_id == profile_id).first()
    if row:
        return row
    prof = db.query(ProfileRow).filter(ProfileRow.id == profile_id).first()
    row = UserSettingsRow(
        profile_id=profile_id,
        display_name=prof.name if prof else None,
        test_email=prof.email if prof else None,
        school_short_name=None,
        affiliations_enabled=False,
        signature="",
        daily_batch_size=10,
        default_tone="warm",
        followup_days=4,
        updated_at=now_iso(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@app.get("/api/settings", response_model=UserSettingsOut)
def get_settings(profile_id: str = Query(...), db: Session = Depends(get_user_db)) -> UserSettingsOut:
    row = _get_or_init_settings(db, profile_id)
    return UserSettingsOut(
        profile_id=row.profile_id,
        display_name=row.display_name,
        test_email=row.test_email,
        school_short_name=row.school_short_name,
        affiliations_enabled=bool(row.affiliations_enabled),
        signature=row.signature,
        daily_batch_size=row.daily_batch_size,
        default_tone=row.default_tone,  # type: ignore[arg-type]
        followup_days=row.followup_days,
        updated_at=row.updated_at,
    )


@app.put("/api/settings", response_model=UserSettingsOut)
def update_settings(
    payload: UserSettingsIn,
    profile_id: str = Query(...),
    db: Session = Depends(get_user_db),
) -> UserSettingsOut:
    row = _get_or_init_settings(db, profile_id)
    row.display_name = payload.display_name
    row.test_email = payload.test_email
    row.school_short_name = payload.school_short_name
    row.affiliations_enabled = payload.affiliations_enabled
    row.signature = payload.signature
    row.daily_batch_size = payload.daily_batch_size
    row.default_tone = payload.default_tone
    row.followup_days = payload.followup_days
    row.updated_at = now_iso()
    db.commit()
    db.refresh(row)
    return UserSettingsOut(
        profile_id=row.profile_id,
        display_name=row.display_name,
        test_email=row.test_email,
        school_short_name=row.school_short_name,
        affiliations_enabled=bool(row.affiliations_enabled),
        signature=row.signature,
        daily_batch_size=row.daily_batch_size,
        default_tone=row.default_tone,  # type: ignore[arg-type]
        followup_days=row.followup_days,
        updated_at=row.updated_at,
    )


@app.post("/api/batch/generate", response_model=BatchGenerateResponse)
def generate_daily_batch(
    payload: BatchGenerateRequest,
    db: Session = Depends(get_user_db),
) -> BatchGenerateResponse:
    prof = db.query(ProfileRow).filter(ProfileRow.id == payload.profile_id).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Profile not found.")
    user_settings = _get_or_init_settings(db, payload.profile_id)
    target_size = payload.size or user_settings.daily_batch_size or 10
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    existing_batch = (
        db.query(BatchItemRow)
        .filter(BatchItemRow.profile_id == payload.profile_id, BatchItemRow.batch_date == today)
        .all()
    )
    existing_ids = {b.person_id for b in existing_batch}

    sent_ids = {
        o.person_id
        for o in db.query(OutreachRow).filter(OutreachRow.profile_id == payload.profile_id).all()
        if o.status in ("Sent", "Replied", "Opened/Replied", "Meeting", "Closed")
    }

    candidates = fetch_all_people_with_companies(include_synthetic=True)
    ranked = rank_matches(_profile_row_to_dict(prof), candidates, limit=200)
    ranked_by_id = {m["person_id"]: m for m in ranked}

    added = 0
    if payload.person_ids:
        for pid in payload.person_ids:
            if pid not in existing_ids and pid in ranked_by_id:
                db.add(
                    BatchItemRow(
                        id=str(uuid.uuid4())[:12],
                        profile_id=payload.profile_id,
                        person_id=pid,
                        batch_date=today,
                        created_at=now_iso(),
                    )
                )
                existing_ids.add(pid)
                added += 1
    else:
        for m in ranked:
            if len(existing_ids) >= target_size:
                break
            pid = m["person_id"]
            if pid not in existing_ids and pid not in sent_ids:
                db.add(
                    BatchItemRow(
                        id=str(uuid.uuid4())[:12],
                        profile_id=payload.profile_id,
                        person_id=pid,
                        batch_date=today,
                        created_at=now_iso(),
                    )
                )
                existing_ids.add(pid)
                added += 1

    db.commit()
    batch_items = [ranked_by_id[pid] for pid in existing_ids if pid in ranked_by_id]
    batch_items.sort(key=lambda x: x["score"], reverse=True)
    return BatchGenerateResponse(
        profile_id=payload.profile_id,
        batch_date=today,
        target_size=target_size,
        added_count=added,
        items=[MatchItem(**m) for m in batch_items],
    )


@app.get("/api/messages", response_model=list[MessageThreadOut])
def list_messages(profile_id: str = Query(...), db: Session = Depends(get_user_db)) -> list[MessageThreadOut]:
    rows = (
        db.query(OutreachRow)
        .filter(OutreachRow.profile_id == profile_id)
        .order_by(OutreachRow.updated_at.desc())
        .all()
    )
    return [
        MessageThreadOut(
            person_id=r.person_id,
            person_name=r.person_name,
            person_role=r.person_role,
            company_name=r.company_name,
            company_sector=r.company_sector,
            status=r.status,  # type: ignore[arg-type]
            subject=r.subject,
            body=r.body,
            notes=r.notes,
            followup_date=r.followup_date,
            updated_at=r.updated_at,
        )
        for r in rows
    ]


@app.get("/api/meetings", response_model=list[MeetingOut])
def list_meetings(profile_id: str = Query(...), db: Session = Depends(get_user_db)) -> list[MeetingOut]:
    rows = (
        db.query(MeetingRow)
        .filter(MeetingRow.profile_id == profile_id)
        .order_by(MeetingRow.date.asc(), MeetingRow.time.asc())
        .all()
    )
    return [
        MeetingOut(
            id=r.id,
            profile_id=r.profile_id,
            person_id=r.person_id,
            person_name=r.person_name,
            company_name=r.company_name,
            date=r.date,
            time=r.time,
            meeting_link=r.meeting_link,
            notes=r.notes,
            created_at=r.created_at,
            updated_at=r.updated_at,
        )
        for r in rows
    ]


@app.post("/api/meetings", response_model=MeetingOut)
def create_meeting(payload: MeetingCreate, db: Session = Depends(get_user_db)) -> MeetingOut:
    person = fetch_person_by_id(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")
    ts = now_iso()
    row = MeetingRow(
        id=str(uuid.uuid4())[:12],
        profile_id=payload.profile_id,
        person_id=payload.person_id,
        person_name=person["name"],
        company_name=person["company"]["name"],
        date=payload.date,
        time=payload.time,
        meeting_link=payload.meeting_link,
        notes=payload.notes,
        created_at=ts,
        updated_at=ts,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return MeetingOut(
        id=row.id,
        profile_id=row.profile_id,
        person_id=row.person_id,
        person_name=row.person_name,
        company_name=row.company_name,
        date=row.date,
        time=row.time,
        meeting_link=row.meeting_link,
        notes=row.notes,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@app.patch("/api/meetings/{meeting_id}", response_model=MeetingOut)
def update_meeting(meeting_id: str, payload: MeetingUpdate, db: Session = Depends(get_user_db)) -> MeetingOut:
    row = db.query(MeetingRow).filter(MeetingRow.id == meeting_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    if payload.date is not None:
        row.date = payload.date
    if payload.time is not None:
        row.time = payload.time
    if payload.meeting_link is not None:
        row.meeting_link = payload.meeting_link
    if payload.notes is not None:
        row.notes = payload.notes
    row.updated_at = now_iso()
    db.commit()
    db.refresh(row)
    return MeetingOut(
        id=row.id,
        profile_id=row.profile_id,
        person_id=row.person_id,
        person_name=row.person_name,
        company_name=row.company_name,
        date=row.date,
        time=row.time,
        meeting_link=row.meeting_link,
        notes=row.notes,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@app.delete("/api/meetings/{meeting_id}")
def delete_meeting(meeting_id: str, db: Session = Depends(get_user_db)) -> dict[str, bool]:
    row = db.query(MeetingRow).filter(MeetingRow.id == meeting_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@app.get("/api/meetings/{meeting_id}/ics")
def download_meeting_ics(meeting_id: str, db: Session = Depends(get_user_db)) -> Response:
    row = db.query(MeetingRow).filter(MeetingRow.id == meeting_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    dt_str = row.date.replace("-", "")
    tm_clean = row.time.replace(":", "")[:4].ljust(4, "0")
    ics = (
        "BEGIN:VCALENDAR\r\n"
        "VERSION:2.0\r\n"
        "PRODID:-//ScoutIndia//Outreach//EN\r\n"
        "BEGIN:VEVENT\r\n"
        f"UID:{row.id}@scoutindia.local\r\n"
        f"DTSTART:{dt_str}T{tm_clean}00Z\r\n"
        f"SUMMARY:Coffee chat with {row.person_name} ({row.company_name})\r\n"
        f"DESCRIPTION:{row.notes or 'Founder outreach call'}\r\n"
        f"LOCATION:{row.meeting_link or 'Online'}\r\n"
        "END:VEVENT\r\n"
        "END:VCALENDAR\r\n"
    )
    return Response(
        content=ics,
        media_type="text/calendar",
        headers={"Content-Disposition": f'attachment; filename="meeting-{row.id}.ics"'},
    )


@app.get("/api/dashboard/stats", response_model=DashboardStatsOut)
def get_dashboard_stats(profile_id: str = Query(...), db: Session = Depends(get_user_db)) -> DashboardStatsOut:
    _, total_contacts = get_seed_counts()
    outreach_rows = db.query(OutreachRow).filter(OutreachRow.profile_id == profile_id).all()
    meeting_rows = db.query(MeetingRow).filter(MeetingRow.profile_id == profile_id).all()
    user_settings = _get_or_init_settings(db, profile_id)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    reached = sum(1 for o in outreach_rows if o.status in ("Sent", "Replied", "Opened/Replied", "Follow-up", "Meeting", "Closed"))
    replies = sum(1 for o in outreach_rows if o.status in ("Replied", "Opened/Replied", "Meeting"))
    response_rate = int(round((replies / reached) * 100)) if reached > 0 else 0

    batch_rows = (
        db.query(BatchItemRow)
        .filter(BatchItemRow.profile_id == profile_id, BatchItemRow.batch_date == today)
        .all()
    )
    sent_ids = {o.person_id for o in outreach_rows if o.status != "Shortlisted" and o.status != "Drafted"}
    batch_completed = sum(1 for b in batch_rows if b.person_id in sent_ids)

    # 7-day weekly activity
    days: list[WeeklyPoint] = []
    base_dt = datetime.now(timezone.utc)
    for offset in range(6, -1, -1):
        d = base_dt - timedelta(days=offset)
        d_str = d.strftime("%Y-%m-%d")
        label = d.strftime("%a")
        s_cnt = sum(1 for o in outreach_rows if o.updated_at.startswith(d_str) and o.status in ("Sent", "Replied", "Opened/Replied", "Meeting"))
        r_cnt = sum(1 for o in outreach_rows if o.updated_at.startswith(d_str) and o.status in ("Replied", "Opened/Replied", "Meeting"))
        days.append(WeeklyPoint(day=label, sent=s_cnt, replied=r_cnt))

    prof = db.query(ProfileRow).filter(ProfileRow.id == profile_id).first()
    top_suggested: list[MatchItem] = []
    if prof:
        candidates = fetch_all_people_with_companies(include_synthetic=True)
        ranked = rank_matches(_profile_row_to_dict(prof), candidates, limit=5)
        top_suggested = [MatchItem(**m) for m in ranked[:5]]

    return DashboardStatsOut(
        total_contacts=total_contacts,
        contacts_reached=reached,
        replies=replies,
        response_rate=response_rate,
        meetings_booked=len(meeting_rows),
        batch_completed=batch_completed,
        batch_target=user_settings.daily_batch_size,
        weekly_activity=days,
        top_suggested=top_suggested,
    )


@app.get("/api/export")
def export_user_data(profile_id: str = Query(...), db: Session = Depends(get_user_db)) -> dict:
    prof = db.query(ProfileRow).filter(ProfileRow.id == profile_id).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Profile not found.")
    user_settings = _get_or_init_settings(db, profile_id)
    outreach_rows = db.query(OutreachRow).filter(OutreachRow.profile_id == profile_id).all()
    meeting_rows = db.query(MeetingRow).filter(MeetingRow.profile_id == profile_id).all()
    return {
        "exported_at": now_iso(),
        "profile": _profile_row_to_dict(prof),
        "settings": {
            "display_name": user_settings.display_name,
            "test_email": user_settings.test_email,
            "school_short_name": user_settings.school_short_name,
            "affiliations_enabled": bool(user_settings.affiliations_enabled),
            "signature": user_settings.signature,
            "daily_batch_size": user_settings.daily_batch_size,
            "default_tone": user_settings.default_tone,
            "followup_days": user_settings.followup_days,
        },
        "outreach": [_outreach_row_to_dict(o) for o in outreach_rows],
        "meetings": [
            {
                "id": m.id,
                "person_id": m.person_id,
                "person_name": m.person_name,
                "company_name": m.company_name,
                "date": m.date,
                "time": m.time,
                "meeting_link": m.meeting_link,
                "notes": m.notes,
            }
            for m in meeting_rows
        ],
    }


@app.delete("/api/me")
def delete_me(profile_id: str = Query(...), db: Session = Depends(get_user_db)) -> dict[str, bool]:
    db.query(BatchItemRow).filter(BatchItemRow.profile_id == profile_id).delete()
    db.query(MeetingRow).filter(MeetingRow.profile_id == profile_id).delete()
    db.query(OutreachRow).filter(OutreachRow.profile_id == profile_id).delete()
    db.query(UserSettingsRow).filter(UserSettingsRow.profile_id == profile_id).delete()
    db.query(ProfileRow).filter(ProfileRow.id == profile_id).delete()
    db.commit()
    return {"deleted": True}
