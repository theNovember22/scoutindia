from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import Column, DateTime, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


class ProfileRow(Base):
    __tablename__ = "profiles"

    id = Column(String(64), primary_key=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), nullable=True)
    headline = Column(String(240), nullable=True)
    education_json = Column(Text, nullable=False, default="[]")
    past_companies_json = Column(Text, nullable=False, default="[]")
    skills_json = Column(Text, nullable=False, default="[]")
    interests_json = Column(Text, nullable=False, default="[]")
    target_roles_json = Column(Text, nullable=False, default="[]")
    raw_text = Column(Text, nullable=True)
    created_at = Column(String(64), nullable=False)
    updated_at = Column(String(64), nullable=False)


class OutreachRow(Base):
    __tablename__ = "outreach"

    id = Column(String(64), primary_key=True)
    profile_id = Column(String(64), nullable=False, index=True)
    person_id = Column(String(120), nullable=False, index=True)
    person_name = Column(String(160), nullable=False)
    person_role = Column(String(160), nullable=False)
    company_name = Column(String(160), nullable=False)
    company_sector = Column(String(80), nullable=False)
    status = Column(String(40), nullable=False, default="Drafted")
    subject = Column(String(240), nullable=True)
    body = Column(Text, nullable=True)
    notes = Column(Text, nullable=False, default="")
    created_at = Column(String(64), nullable=False)
    updated_at = Column(String(64), nullable=False)


_connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(settings.DATABASE_URL, connect_args=_connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def init_user_db() -> None:
    Base.metadata.create_all(bind=engine)


def get_user_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def migrate_education_json(raw_value: Any) -> dict[str, Any]:
    """Migrate legacy list[str] education or normalize structured EducationInfo dict."""
    if isinstance(raw_value, str):
        try:
            parsed = json.loads(raw_value)
        except Exception:
            parsed = []
    else:
        parsed = raw_value

    if isinstance(parsed, dict) and ("ug" in parsed or "has_pg" in parsed or "pg" in parsed):
        has_pg = bool(parsed.get("has_pg"))
        pg = parsed.get("pg") if has_pg else None
        return {"ug": parsed.get("ug"), "has_pg": has_pg, "pg": pg}

    if isinstance(parsed, list) and parsed:
        # Best-effort migration from legacy string[]
        first = str(parsed[0]).strip()
        ug_entry = (
            {
                "college": first,
                "course": "Degree",
                "branch": None,
                "start_year": None,
                "end_year": None,
                "ongoing": False,
            }
            if first
            else None
        )
        pg_entry = None
        has_pg = False
        if len(parsed) > 1 and str(parsed[1]).strip():
            has_pg = True
            pg_entry = {
                "college": str(parsed[1]).strip(),
                "course": "PG Degree",
                "branch": None,
                "start_year": None,
                "end_year": None,
                "ongoing": False,
            }
        return {"ug": ug_entry, "has_pg": has_pg, "pg": pg_entry}

    return {"ug": None, "has_pg": False, "pg": None}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# --- Read-only Seed DB helpers ---

def _seed_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(f"file:{settings.SEED_DB_PATH}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def fetch_all_people_with_companies(
    sector: Optional[str] = None,
    hq_city: Optional[str] = None,
    stage: Optional[str] = None,
) -> list[dict[str, Any]]:
    conn = _seed_conn()
    try:
        query = """
            SELECT
                p.id AS person_id, p.name AS person_name, p.role, p.bio,
                p.education, p.past_companies, p.skills, p.interests,
                p.public_profile_url, p.source_urls AS person_sources,
                p.email_guess, p.email_status, p.email_confidence, p.mx_provider,
                c.id AS company_id, c.name AS company_name, c.website, c.sector,
                c.stage, c.hq_city, c.founded_year, c.description, c.tags,
                c.source_urls AS company_sources
            FROM people p
            JOIN companies c ON p.company_id = c.id
            WHERE 1=1
        """
        params: list[Any] = []
        if sector:
            query += " AND LOWER(c.sector) = LOWER(?)"
            params.append(sector)
        if hq_city:
            query += " AND LOWER(c.hq_city) = LOWER(?)"
            params.append(hq_city)
        if stage:
            query += " AND LOWER(c.stage) = LOWER(?)"
            params.append(stage)

        rows = conn.execute(query, params).fetchall()
        results: list[dict[str, Any]] = []
        for r in rows:
            results.append({
                "id": r["person_id"],
                "name": r["person_name"],
                "role": r["role"],
                "bio": r["bio"],
                "education": json.loads(r["education"]),
                "past_companies": json.loads(r["past_companies"]),
                "skills": json.loads(r["skills"]),
                "interests": json.loads(r["interests"]),
                "public_profile_url": r["public_profile_url"],
                "source_urls": json.loads(r["person_sources"]),
                "email_guess": r["email_guess"],
                "email_status": r["email_status"],
                "email_confidence": float(r["email_confidence"]),
                "mx_provider": r["mx_provider"],
                "company": {
                    "id": r["company_id"],
                    "name": r["company_name"],
                    "website": r["website"],
                    "sector": r["sector"],
                    "stage": r["stage"],
                    "hq_city": r["hq_city"],
                    "founded_year": r["founded_year"],
                    "description": r["description"],
                    "tags": json.loads(r["tags"]),
                    "source_urls": json.loads(r["company_sources"]),
                },
            })
        return results
    finally:
        conn.close()


def fetch_person_by_id(person_id: str) -> Optional[dict[str, Any]]:
    all_people = fetch_all_people_with_companies()
    for p in all_people:
        if p["id"] == person_id:
            return p
    return None


def get_seed_counts() -> tuple[int, int]:
    conn = _seed_conn()
    try:
        c_cnt = conn.execute("SELECT COUNT(*) FROM companies").fetchone()[0]
        p_cnt = conn.execute("SELECT COUNT(*) FROM people").fetchone()[0]
        return int(c_cnt), int(p_cnt)
    finally:
        conn.close()
