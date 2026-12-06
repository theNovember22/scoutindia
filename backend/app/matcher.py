from __future__ import annotations

from typing import Any, Optional
from rank_bm25 import BM25Okapi
from rapidfuzz import fuzz


def _tokenize(text: str) -> list[str]:
    return [t.strip(".,;:()[]{}\"'").lower() for t in text.split() if len(t) > 1]


def _fuzzy_overlap(user_items: list[str], target_items: list[str], threshold: int = 84) -> list[str]:
    matches: list[str] = []
    for u in user_items:
        for t in target_items:
            if u.lower() == t.lower() or fuzz.token_set_ratio(u.lower(), t.lower()) >= threshold:
                if t not in matches:
                    matches.append(t)
                break
    return matches


def _college_group(college: str) -> Optional[str]:
    low = college.lower()
    if low.startswith("iit ") or "indian institute of technology" in low:
        return "IIT"
    if low.startswith("nit ") or "national institute of technology" in low:
        return "NIT"
    if low.startswith("iiit ") or "international institute of information technology" in low:
        return "IIIT"
    if low.startswith("iim ") or "indian institute of management" in low:
        return "IIM"
    if "bits " in low or "birla institute of technology" in low:
        return "BITS"
    return None


def _format_years(entry: dict[str, Any]) -> str:
    sy = entry.get("start_year")
    ey = entry.get("end_year")
    ongoing = entry.get("ongoing")
    if sy and ey:
        return f"{sy} to {ey}"
    if sy and ongoing:
        return f"{sy} to Present"
    if ey:
        return f"Class of {ey}"
    return ""


def _extract_user_edu_entries(edu_raw: Any) -> tuple[Optional[dict[str, Any]], Optional[dict[str, Any]]]:
    if isinstance(edu_raw, dict):
        ug = edu_raw.get("ug")
        pg = edu_raw.get("pg") if edu_raw.get("has_pg") else None
        return ug, pg
    if isinstance(edu_raw, list) and edu_raw:
        return {"college": str(edu_raw[0]), "course": "Degree", "branch": None, "start_year": None, "end_year": None, "ongoing": False}, None
    return None, None


def rank_matches(
    profile: dict[str, Any],
    candidates: list[dict[str, Any]],
    limit: int = 40,
) -> list[dict[str, Any]]:
    if not candidates:
        return []

    ug_entry, pg_entry = _extract_user_edu_entries(profile.get("education"))
    user_edu_tokens: list[str] = []
    for entry in (ug_entry, pg_entry):
        if entry:
            if entry.get("college"):
                user_edu_tokens.append(entry["college"])
            if entry.get("course"):
                user_edu_tokens.append(entry["course"])
            if entry.get("branch"):
                user_edu_tokens.append(entry["branch"])

    user_past = profile.get("past_companies", [])
    user_skills = profile.get("skills", [])
    user_interests = profile.get("interests", [])

    user_query_tokens = _tokenize(
        " ".join(user_edu_tokens + user_past + user_skills + user_interests + [profile.get("headline") or ""])
    )

    corpus = []
    for p in candidates:
        c = p["company"]
        doc_str = " ".join(
            [p["name"], p["role"], p.get("bio") or "", c["name"], c["sector"], c["description"]]
            + p["education"]
            + p["past_companies"]
            + p["skills"]
            + p["interests"]
            + c["tags"]
        )
        corpus.append(_tokenize(doc_str))

    bm25 = BM25Okapi(corpus)
    bm25_scores = bm25.get_scores(user_query_tokens) if user_query_tokens else [0.0] * len(candidates)
    max_bm25 = max(bm25_scores) if len(bm25_scores) and max(bm25_scores) > 0 else 1.0

    ranked: list[dict[str, Any]] = []
    for idx, p in enumerate(candidates):
        c = p["company"]
        person_edu: list[str] = p["education"] or []

        # Structured education matching
        edu_score = 0.0
        edu_reasons: list[str] = []
        edu_facts: list[str] = []

        # 1. Exact same college (UG strongest, then PG)
        ug_college_hit = None
        pg_college_hit = None
        if ug_entry and ug_entry.get("college"):
            hits = _fuzzy_overlap([ug_entry["college"]], person_edu, threshold=88)
            if hits:
                ug_college_hit = hits[0]
                yr_str = _format_years(ug_entry)
                yr_suffix = f" ({yr_str})" if yr_str else ""
                edu_score += 24.0
                edu_reasons.append(f"You both studied at {ug_college_hit}{yr_suffix}")
                edu_facts.append(f"Education (same_college): {ug_college_hit}")

        if pg_entry and pg_entry.get("college"):
            hits = _fuzzy_overlap([pg_entry["college"]], person_edu, threshold=88)
            if hits and hits[0] != ug_college_hit:
                pg_college_hit = hits[0]
                yr_str = _format_years(pg_entry)
                yr_suffix = f" ({yr_str})" if yr_str else ""
                edu_score += 20.0
                edu_reasons.append(f"You both studied at {pg_college_hit}{yr_suffix}")
                edu_facts.append(f"Education (same_college): {pg_college_hit}")

        # 2. Same college group (e.g. both IIT / NIT / BITS / IIM) if no exact college hit
        if not ug_college_hit and not pg_college_hit and person_edu:
            for entry in (pg_entry, ug_entry):
                if not entry or not entry.get("college"):
                    continue
                u_grp = _college_group(entry["college"])
                if not u_grp:
                    continue
                matched_p = next((pe for pe in person_edu if _college_group(pe) == u_grp), None)
                if matched_p:
                    edu_score += 10.0
                    edu_reasons.append(f"Both from the {u_grp} network ({entry['college']} & {matched_p})")
                    edu_facts.append(f"Education (same_college_group): {u_grp}")
                    break

        # 3. Same branch / technical discipline
        for entry in (pg_entry, ug_entry):
            if entry and entry.get("branch"):
                branch = entry["branch"]
                target_text = " ".join(p["skills"] + p["interests"] + [p.get("bio") or ""])
                if branch.lower() in target_text.lower() or fuzz.partial_ratio(branch.lower(), target_text.lower()) >= 85:
                    edu_score += 8.0
                    edu_reasons.append(f"Shared academic branch focus: {branch}")
                    edu_facts.append(f"Education (same_branch): {branch}")
                    break

        # 4. Same degree level (e.g. PG/M.Tech/MBA)
        if pg_entry and len(person_edu) >= 2:
            edu_score += 4.0
            edu_facts.append(f"Education (same_degree_level): Postgraduate ({pg_entry.get('course')})")

        # 5. Overlapping years / recent batch proximity with company founding
        founded = c.get("founded_year")
        for entry in (pg_entry, ug_entry):
            if entry and founded and (entry.get("end_year") or entry.get("start_year")):
                ref_yr = entry.get("end_year") or entry.get("start_year")
                if ref_yr and abs(int(ref_yr) - int(founded)) <= 2:
                    edu_score += 4.0
                    edu_facts.append(f"Education (overlapping_years): {ref_yr} ~ {c['name']} founded {founded}")
                    break

        past_hits = _fuzzy_overlap(user_past, p["past_companies"] + [c["name"]], threshold=86)
        skill_hits = _fuzzy_overlap(user_skills, p["skills"] + c["tags"], threshold=82)
        interest_hits = _fuzzy_overlap(
            user_interests + user_skills,
            p["interests"] + [c["sector"]] + c["tags"],
            threshold=80,
        )

        bm25_norm = float(bm25_scores[idx]) / max_bm25  # 0..1

        raw_score = (
            min(edu_score, 40.0)
            + min(len(past_hits), 2) * 20.0
            + min(len(skill_hits), 4) * 9.0
            + min(len(interest_hits), 3) * 8.0
            + bm25_norm * 24.0
        )
        if c["stage"] in ("Seed", "Series A", "Bootstrapped"):
            raw_score += 5.0

        score = int(max(12, min(99, round(raw_score))))

        reasons: list[str] = list(edu_reasons)
        shared_facts: list[str] = list(edu_facts)

        if past_hits:
            reasons.append(f"Overlapping company background: {', '.join(past_hits)}")
            shared_facts.extend([f"Past company: {pc}" for pc in past_hits])
        if skill_hits:
            top_skills = ", ".join(skill_hits[:4])
            reasons.append(f"Technical & stack overlap: {top_skills}")
            shared_facts.extend([f"Skill/Stack: {s}" for s in skill_hits[:4]])
        if interest_hits:
            top_int = ", ".join(interest_hits[:3])
            reasons.append(f"Aligned domain focus: {top_int}")
            shared_facts.extend([f"Domain/Interest: {i}" for i in interest_hits[:3]])

        if not reasons:
            reasons.append(
                f"{c['sector']} startup ({c['stage']}) in {c['hq_city']} — strong fit for founding engineering roles"
            )
            shared_facts.append(f"Sector: {c['sector']} ({c['hq_city']})")

        ranked.append({
            "person_id": p["id"],
            "name": p["name"],
            "role": p["role"],
            "company": c,
            "score": score,
            "reasons": reasons,
            "shared_facts": shared_facts,
            "email_guess": p["email_guess"],
            "email_status": p["email_status"],
            "email_confidence": p["email_confidence"],
        })

    ranked.sort(key=lambda x: x["score"], reverse=True)
    return ranked[:limit]
