from __future__ import annotations

import json
import logging
import uuid
from typing import Optional

from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from .config import settings
from .cv_parser import SAMPLE_CV_TEXT, extract_text_from_file, parse_cv_text
from .db import (
    OutreachRow,
    ProfileRow,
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
from .mailer import SendGuardError, send_test_email
from .matcher import rank_matches
from .schemas import (
    EmailDraftRequest,
    EmailDraftResponse,
    EmailSendRequest,
    EmailSendResponse,
    HealthResponse,
    MatchItem,
    OutreachCreate,
    OutreachOut,
    OutreachUpdate,
    PersonDetail,
    ProfileCreate,
    ProfileOut,
    ProfileUpdate,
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
    include_synthetic: bool = Query(default=True),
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
        include_synthetic=include_synthetic,
    )
    ranked = rank_matches(profile_dict, candidates, limit=limit)
    logger.info(
        "GET /api/matches profile_id=%s filters=(%s,%s,%s) include_synthetic=%s candidates=%d results=%d",
        profile_id,
        sector,
        hq_city,
        stage,
        include_synthetic,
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
    include_synthetic: bool = Query(default=True),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[MatchItem]:
    """Stateless match endpoint accepting profile JSON directly (resilient across serverless containers)."""
    profile_dict = payload.model_dump()
    candidates = fetch_all_people_with_companies(
        sector=sector,
        hq_city=hq_city,
        stage=stage,
        include_synthetic=include_synthetic,
    )
    ranked = rank_matches(profile_dict, candidates, limit=limit)
    logger.info(
        "POST /api/matches name=%s filters=(%s,%s,%s) include_synthetic=%s candidates=%d results=%d",
        payload.name,
        sector,
        hq_city,
        stage,
        include_synthetic,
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
        raise HTTPException(status_code=404, detail="Profile not found.")
    person = fetch_person_by_id(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")

    draft = draft_grounded_email(
        _profile_row_to_dict(row),
        person,
        tone=payload.tone,
        length=payload.length,
    )
    return EmailDraftResponse(**draft)


@app.post("/api/emails/send", response_model=EmailSendResponse)
@limiter.limit("15/minute")
def send_email_test_only(
    request: Request,
    payload: EmailSendRequest,
    db: Session = Depends(get_user_db),
) -> EmailSendResponse:
    row = db.query(ProfileRow).filter(ProfileRow.id == payload.profile_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Profile not found.")
    person = fetch_person_by_id(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")

    try:
        res = send_test_email(
            to_email=payload.to_email,
            profile_email=row.email,
            subject=payload.subject,
            body=payload.body,
        )
    except SendGuardError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"SMTP delivery failed: {exc}") from exc

    # Automatically record or update outreach item to "Sent"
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
                notes="Test-mode email sent to self.",
                created_at=ts,
                updated_at=ts,
            )
        )
    db.commit()
    return EmailSendResponse(**res)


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
    row.updated_at = now_iso()

    db.commit()
    db.refresh(row)
    return OutreachOut(**_outreach_row_to_dict(row))
