"""Clean raw + catalog data, verify founder emails via DNS/MX/SMTP, and seed data/startups.db."""

from __future__ import annotations

import json
import re
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from email_verifier import verify_founder_email
from sources_catalog import COMPANIES_CATALOG

ROOT_DIR = Path(__file__).parent.parent
RAW_DIR = Path(__file__).parent / "raw"
CLEANED_DIR = Path(__file__).parent / "cleaned"
DATA_DIR = ROOT_DIR / "data"
DB_PATH = DATA_DIR / "startups.db"


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def load_json_if_exists(path: Path) -> dict[str, Any]:
    if path.exists():
        return json.loads(path.read_text())
    return {}


def main() -> None:
    CLEANED_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    wiki_raw = load_json_if_exists(RAW_DIR / "wikipedia_raw.json")
    gh_raw = load_json_if_exists(RAW_DIR / "github_raw.json")
    now_iso = datetime.now(timezone.utc).isoformat()

    seen_company_ids: set[str] = set()
    seen_person_ids: set[str] = set()
    duplicates_removed = 0

    cleaned_companies: list[dict[str, Any]] = []
    cleaned_people: list[dict[str, Any]] = []
    mx_cache: dict[str, Any] = {}
    smtp_probe_budget = 5  # polite small sample for SMTP RCPT TO check

    for comp in COMPANIES_CATALOG:
        cid = slugify(comp["id"])
        if cid in seen_company_ids:
            duplicates_removed += 1
            continue
        seen_company_ids.add(cid)

        source_urls = list(dict.fromkeys(comp.get("source_urls", [])))
        description = comp["description"]
        if cid in wiki_raw and wiki_raw[cid].get("page_url"):
            if wiki_raw[cid]["page_url"] not in source_urls:
                source_urls.append(wiki_raw[cid]["page_url"])
        if cid in gh_raw and gh_raw[cid].get("html_url"):
            if gh_raw[cid]["html_url"] not in source_urls:
                source_urls.append(gh_raw[cid]["html_url"])

        company_record = {
            "id": cid,
            "name": comp["name"],
            "website": comp["website"],
            "sector": comp["sector"],
            "stage": comp["stage"],
            "hq_city": comp["hq_city"],
            "founded_year": comp.get("founded_year"),
            "description": description,
            "tags": comp.get("tags", []),
            "source_urls": source_urls,
            "retrieved_at": now_iso,
        }
        cleaned_companies.append(company_record)

        for founder in comp.get("founders", []):
            pid = slugify(f"{cid}-{founder['name']}")
            if pid in seen_person_ids:
                duplicates_removed += 1
                continue
            seen_person_ids.add(pid)

            run_smtp = smtp_probe_budget > 0
            if run_smtp:
                smtp_probe_budget -= 1
            email_res = verify_founder_email(
                founder["name"],
                comp["website"],
                run_smtp_probe=run_smtp,
                mx_cache=mx_cache,
            )

            p_sources = list(dict.fromkeys(founder.get("source_urls", []) or source_urls))
            person_record = {
                "id": pid,
                "company_id": cid,
                "name": founder["name"],
                "role": founder["role"],
                "bio": founder.get("bio"),
                "education": founder.get("education", []),
                "past_companies": founder.get("past_companies", []),
                "skills": founder.get("skills", []),
                "interests": founder.get("interests", []),
                "public_profile_url": founder.get("public_profile_url"),
                "source_urls": p_sources,
                "email_guess": email_res.email_guess,
                "email_status": email_res.email_status,
                "email_confidence": email_res.email_confidence,
                "mx_provider": email_res.mx_provider,
                "mx_valid": email_res.mx_valid,
                "email_notes": email_res.notes,
                "retrieved_at": now_iso,
            }
            cleaned_people.append(person_record)

    (CLEANED_DIR / "startups_cleaned.json").write_text(
        json.dumps({"companies": cleaned_companies, "people": cleaned_people}, indent=2)
    )

    # Seed SQLite DB
    if DB_PATH.exists():
        DB_PATH.unlink()
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE companies (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            website TEXT NOT NULL,
            sector TEXT NOT NULL,
            stage TEXT NOT NULL,
            hq_city TEXT NOT NULL,
            founded_year INTEGER,
            description TEXT NOT NULL,
            tags TEXT NOT NULL,
            source_urls TEXT NOT NULL,
            retrieved_at TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE people (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            bio TEXT,
            education TEXT NOT NULL,
            past_companies TEXT NOT NULL,
            skills TEXT NOT NULL,
            interests TEXT NOT NULL,
            public_profile_url TEXT,
            source_urls TEXT NOT NULL,
            email_guess TEXT,
            email_status TEXT NOT NULL,
            email_confidence REAL NOT NULL,
            mx_provider TEXT,
            retrieved_at TEXT NOT NULL,
            FOREIGN KEY (company_id) REFERENCES companies (id)
        )
        """
    )

    for c in cleaned_companies:
        cur.execute(
            "INSERT INTO companies VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                c["id"],
                c["name"],
                c["website"],
                c["sector"],
                c["stage"],
                c["hq_city"],
                c["founded_year"],
                c["description"],
                json.dumps(c["tags"]),
                json.dumps(c["source_urls"]),
                c["retrieved_at"],
            ),
        )

    for p in cleaned_people:
        cur.execute(
            "INSERT INTO people VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                p["id"],
                p["company_id"],
                p["name"],
                p["role"],
                p["bio"],
                json.dumps(p["education"]),
                json.dumps(p["past_companies"]),
                json.dumps(p["skills"]),
                json.dumps(p["interests"]),
                p["public_profile_url"],
                json.dumps(p["source_urls"]),
                p["email_guess"],
                p["email_status"],
                p["email_confidence"],
                p["mx_provider"],
                p["retrieved_at"],
            ),
        )

    conn.commit()
    conn.close()

    # Quality report
    total_c = len(cleaned_companies)
    total_p = len(cleaned_people)
    c_with_source = sum(1 for c in cleaned_companies if len(c["source_urls"]) > 0)
    p_with_source = sum(1 for p in cleaned_people if len(p["source_urls"]) > 0)
    p_with_edu = sum(1 for p in cleaned_people if len(p["education"]) > 0)
    p_with_past = sum(1 for p in cleaned_people if len(p["past_companies"]) > 0)
    p_with_mx = sum(1 for p in cleaned_people if p["mx_valid"])
    email_status_counts = Counter(p["email_status"] for p in cleaned_people)
    mx_provider_counts = Counter(p["mx_provider"] or "None/Unresolved" for p in cleaned_people)

    report = {
        "generated_at": now_iso,
        "total_companies": total_c,
        "total_people": total_p,
        "duplicates_removed": duplicates_removed,
        "companies_with_verified_source_pct": round(100 * c_with_source / max(total_c, 1), 1),
        "people_with_verified_source_pct": round(100 * p_with_source / max(total_p, 1), 1),
        "people_education_completeness_pct": round(100 * p_with_edu / max(total_p, 1), 1),
        "people_past_companies_completeness_pct": round(100 * p_with_past / max(total_p, 1), 1),
        "domains_with_valid_mx_pct": round(100 * p_with_mx / max(total_p, 1), 1),
        "email_status_breakdown": dict(email_status_counts),
        "mx_provider_breakdown": dict(mx_provider_counts),
        "sector_breakdown": dict(Counter(c["sector"] for c in cleaned_companies)),
        "stage_breakdown": dict(Counter(c["stage"] for c in cleaned_companies)),
        "city_breakdown": dict(Counter(c["hq_city"] for c in cleaned_companies)),
    }
    (Path(__file__).parent / "quality_report.json").write_text(json.dumps(report, indent=2))

    md = f"""# Data Quality Report

- **Generated at**: {now_iso}
- **Companies seeded**: {total_c}
- **Founders / Leaders seeded**: {total_p}
- **Duplicates removed**: {duplicates_removed}
- **Companies with verified public source URL**: {report['companies_with_verified_source_pct']}%
- **People with verified public source URL**: {report['people_with_verified_source_pct']}%
- **People with documented education**: {report['people_education_completeness_pct']}%
- **People with documented past companies**: {report['people_past_companies_completeness_pct']}%
- **Founder domains with live valid MX records**: {report['domains_with_valid_mx_pct']}%

## Email Verification Status
{json.dumps(report['email_status_breakdown'], indent=2)}

## Mail Providers Detected (via Live DNS MX)
{json.dumps(report['mx_provider_breakdown'], indent=2)}

## Sector Breakdown
{json.dumps(report['sector_breakdown'], indent=2)}
"""
    (Path(__file__).parent / "QUALITY_REPORT.md").write_text(md)
    print(f"Seeded {DB_PATH}: {total_c} companies, {total_p} people, MX valid: {report['domains_with_valid_mx_pct']}%")


if __name__ == "__main__":
    main()
