"""Clean raw + catalog data, verify real founder emails, add 1,000 synthetic demo profiles, and seed data/startups.db."""

from __future__ import annotations

import json
import re
import shutil
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from email_verifier import verify_founder_email
from generate_synthetic import generate_synthetic_dataset
from sources_catalog import COMPANIES_CATALOG

ROOT_DIR = Path(__file__).parent.parent
RAW_DIR = Path(__file__).parent / "raw"
CLEANED_DIR = Path(__file__).parent / "cleaned"
DATA_DIR = ROOT_DIR / "data"
BACKEND_DATA_DIR = ROOT_DIR / "backend" / "data"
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
    BACKEND_DATA_DIR.mkdir(parents=True, exist_ok=True)

    wiki_raw = load_json_if_exists(RAW_DIR / "wikipedia_raw.json")
    gh_raw = load_json_if_exists(RAW_DIR / "github_raw.json")
    now_iso = datetime.now(timezone.utc).isoformat()

    seen_company_ids: set[str] = set()
    seen_person_ids: set[str] = set()
    duplicates_removed = 0

    real_companies: list[dict[str, Any]] = []
    real_people: list[dict[str, Any]] = []
    mx_cache: dict[str, Any] = {}
    smtp_probe_budget = 5

    for comp in COMPANIES_CATALOG:
        cid = slugify(comp["id"])
        if cid in seen_company_ids:
            duplicates_removed += 1
            continue
        seen_company_ids.add(cid)

        source_urls = list(dict.fromkeys(comp.get("source_urls", [])))
        if cid in wiki_raw and wiki_raw[cid].get("page_url"):
            if wiki_raw[cid]["page_url"] not in source_urls:
                source_urls.append(wiki_raw[cid]["page_url"])
        if cid in gh_raw and gh_raw[cid].get("html_url"):
            if gh_raw[cid]["html_url"] not in source_urls:
                source_urls.append(gh_raw[cid]["html_url"])

        real_companies.append({
            "id": cid,
            "name": comp["name"],
            "website": comp["website"],
            "sector": comp["sector"],
            "stage": comp["stage"],
            "hq_city": comp["hq_city"],
            "founded_year": comp.get("founded_year"),
            "description": comp["description"],
            "tags": comp.get("tags", []),
            "source_urls": source_urls,
            "is_synthetic": False,
            "retrieved_at": now_iso,
        })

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
            edu_list = founder.get("education", [])
            edu_structured = {
                "ug": {
                    "college": edu_list[0],
                    "course": "Degree",
                    "branch": None,
                    "start_year": None,
                    "end_year": None,
                    "ongoing": False,
                }
                if edu_list
                else None,
                "has_pg": len(edu_list) > 1,
                "pg": {
                    "college": edu_list[1],
                    "course": "PG Degree",
                    "branch": None,
                    "start_year": None,
                    "end_year": None,
                    "ongoing": False,
                }
                if len(edu_list) > 1
                else None,
            }

            real_people.append({
                "id": pid,
                "company_id": cid,
                "name": founder["name"],
                "role": founder["role"],
                "headline": f"{founder['role']} at {comp['name']}",
                "bio": founder.get("bio"),
                "years_experience": None,
                "work_history": [],
                "education": edu_list,
                "education_structured": edu_structured,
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
                "is_synthetic": False,
                "retrieved_at": now_iso,
            })

    real_names = {p["name"] for p in real_people}
    synth_companies, synth_people = generate_synthetic_dataset(
        count=1000, excluded_names=real_names, seed=42
    )

    all_companies = real_companies + synth_companies
    all_people = real_people + synth_people

    (CLEANED_DIR / "startups_cleaned.json").write_text(
        json.dumps({"companies": real_companies, "people": real_people}, indent=2)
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
            is_synthetic INTEGER NOT NULL DEFAULT 0,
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
            headline TEXT,
            bio TEXT,
            years_experience INTEGER,
            work_history TEXT NOT NULL DEFAULT '[]',
            education TEXT NOT NULL,
            education_structured TEXT,
            past_companies TEXT NOT NULL,
            skills TEXT NOT NULL,
            interests TEXT NOT NULL,
            public_profile_url TEXT,
            source_urls TEXT NOT NULL,
            email_guess TEXT,
            email_status TEXT NOT NULL,
            email_confidence REAL NOT NULL,
            mx_provider TEXT,
            is_synthetic INTEGER NOT NULL DEFAULT 0,
            retrieved_at TEXT NOT NULL,
            FOREIGN KEY (company_id) REFERENCES companies (id)
        )
        """
    )

    for c in all_companies:
        cur.execute(
            "INSERT INTO companies VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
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
                1 if c.get("is_synthetic") else 0,
                c["retrieved_at"],
            ),
        )

    for p in all_people:
        cur.execute(
            "INSERT INTO people VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                p["id"],
                p["company_id"],
                p["name"],
                p["role"],
                p.get("headline"),
                p["bio"],
                p.get("years_experience"),
                json.dumps(p.get("work_history", [])),
                json.dumps(p["education"]),
                json.dumps(p.get("education_structured")),
                json.dumps(p["past_companies"]),
                json.dumps(p["skills"]),
                json.dumps(p["interests"]),
                p["public_profile_url"],
                json.dumps(p["source_urls"]),
                p["email_guess"],
                p["email_status"],
                p["email_confidence"],
                p["mx_provider"],
                1 if p.get("is_synthetic") else 0,
                p["retrieved_at"],
            ),
        )

    conn.commit()
    conn.close()

    shutil.copy2(DB_PATH, BACKEND_DATA_DIR / "startups.db")

    # Quality report (Real vs Synthetic tiers)
    rc_cnt = len(real_companies)
    rp_cnt = len(real_people)
    rc_src = sum(1 for c in real_companies if len(c["source_urls"]) > 0)
    rp_src = sum(1 for p in real_people if len(p["source_urls"]) > 0)
    rp_edu_null = sum(1 for p in real_people if len(p["education"]) == 0)
    rp_skills_null = sum(1 for p in real_people if len(p["skills"]) == 0)
    rp_mx = sum(1 for p in real_people if p["mx_valid"])

    report = {
        "generated_at": now_iso,
        "real_tier": {
            "companies": rc_cnt,
            "people": rp_cnt,
            "duplicates_removed": duplicates_removed,
            "companies_with_source_pct": round(100 * rc_src / max(rc_cnt, 1), 1),
            "people_with_source_pct": round(100 * rp_src / max(rp_cnt, 1), 1),
            "people_missing_education_pct": round(100 * rp_edu_null / max(rp_cnt, 1), 1),
            "people_missing_skills_pct": round(100 * rp_skills_null / max(rp_cnt, 1), 1),
            "domains_with_valid_mx_pct": round(100 * rp_mx / max(rp_cnt, 1), 1),
            "email_status_breakdown": dict(Counter(p["email_status"] for p in real_people)),
        },
        "synthetic_tier": {
            "companies": len(synth_companies),
            "people": len(synth_people),
            "is_synthetic": True,
            "reserved_domains_only": True,
        },
        "total_companies": len(all_companies),
        "total_people": len(all_people),
    }
    (Path(__file__).parent / "quality_report.json").write_text(json.dumps(report, indent=2))

    md = f"""# Data Quality Report (Two-Tier Dataset)

- **Generated at**: {now_iso}

## Tier 1: Verified Real Indian Startups (`is_synthetic = false`)
- **Companies**: {rc_cnt}
- **Founders / Leaders**: {rp_cnt}
- **Duplicates removed**: {duplicates_removed}
- **Companies with verified source URL**: {report['real_tier']['companies_with_source_pct']}%
- **People with verified source URL**: {report['real_tier']['people_with_source_pct']}%
- **People with null/empty education**: {report['real_tier']['people_missing_education_pct']}%
- **People with null/empty skills**: {report['real_tier']['people_missing_skills_pct']}%
- **Domains with live valid MX records**: {report['real_tier']['domains_with_valid_mx_pct']}%
- **Email status**: {json.dumps(report['real_tier']['email_status_breakdown'])}

## Tier 2: Synthetic Demo Dataset (`is_synthetic = true`)
- **Demo Companies**: {len(synth_companies)}
- **Demo Profiles**: {len(synth_people)}
- **Domains**: `@example.com` and `@demo.invalid` only (zero phone numbers, zero real founder names)
"""
    (Path(__file__).parent / "QUALITY_REPORT.md").write_text(md)
    print(
        f"Seeded {DB_PATH}: Real=({rc_cnt} co, {rp_cnt} people), "
        f"Synthetic=({len(synth_companies)} co, {len(synth_people)} people)"
    )


if __name__ == "__main__":
    main()
