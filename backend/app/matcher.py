from __future__ import annotations

import json
import logging
from typing import Any, Optional

import numpy as np
from rank_bm25 import BM25Okapi
from rapidfuzz import fuzz

from .config import settings

logger = logging.getLogger("scoutindia.matcher")

_EMBED_MATRIX: Optional[np.ndarray] = None
_EMBED_ID_TO_IDX: Optional[dict[str, int]] = None
_FASTEMBED_MODEL: Any = None
_FASTEMBED_TRIED = False


def _load_vector_index() -> tuple[Optional[np.ndarray], Optional[dict[str, int]], Any]:
    global _EMBED_MATRIX, _EMBED_ID_TO_IDX, _FASTEMBED_MODEL, _FASTEMBED_TRIED

    if _EMBED_MATRIX is None and settings.EMBEDDINGS_PATH.exists() and settings.EMBEDDINGS_IDS_PATH.exists():
        try:
            _EMBED_MATRIX = np.load(settings.EMBEDDINGS_PATH)
            ids = json.loads(settings.EMBEDDINGS_IDS_PATH.read_text())
            _EMBED_ID_TO_IDX = {pid: idx for idx, pid in enumerate(ids)}
        except Exception as exc:
            logger.warning("Failed to load embeddings.npy: %s", exc)
            _EMBED_MATRIX = None
            _EMBED_ID_TO_IDX = None

    if not _FASTEMBED_TRIED:
        _FASTEMBED_TRIED = True
        try:
            from fastembed import TextEmbedding  # type: ignore

            _FASTEMBED_MODEL = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
        except Exception as exc:
            logger.info("fastembed unavailable (%s); will use BM25 fallback.", exc)
            _FASTEMBED_MODEL = None

    return _EMBED_MATRIX, _EMBED_ID_TO_IDX, _FASTEMBED_MODEL


def _tokenize(text: str) -> list[str]:
    return [t.strip(".,;:()[]{}\"'").lower() for t in text.split() if len(t) > 1]


CANONICAL_TERMS: dict[str, str] = {
    "python": "Python",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "react": "React",
    "next.js": "Next.js",
    "node.js": "Node.js",
    "fastapi": "FastAPI",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "postgresql": "PostgreSQL",
    "mongodb": "MongoDB",
    "graphql": "GraphQL",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "llms": "LLMs",
    "nlp": "NLP",
    "ml": "Machine Learning",
    "ai": "AI",
    "saas": "SaaS",
    "b2b": "B2B",
    "fintech": "Fintech",
    "devtools": "DevTools",
    "open source": "Open Source",
    "open-source": "Open Source",
    "deep learning": "Deep Learning",
    "ai agents": "AI Agents",
    "mlops": "MLOps",
    "upi": "UPI",
    "api": "API",
}


def _normalize_term(term: str) -> str:
    low = term.strip().lower()
    if low in CANONICAL_TERMS:
        return CANONICAL_TERMS[low]
    return term.strip()


def _fuzzy_overlap(user_items: list[str], target_items: list[str], threshold: int = 84) -> list[str]:
    matches: list[str] = []
    seen_lower: set[str] = set()
    for u in user_items:
        for t in target_items:
            if u.lower() == t.lower() or fuzz.token_set_ratio(u.lower(), t.lower()) >= threshold:
                norm = _normalize_term(t)
                if norm.lower() not in seen_lower:
                    seen_lower.add(norm.lower())
                    matches.append(norm)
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
        return {
            "college": str(edu_raw[0]),
            "course": "Degree",
            "branch": None,
            "start_year": None,
            "end_year": None,
            "ongoing": False,
        }, None
    return None, None


def _profile_to_query_text(profile: dict[str, Any], ug_entry: Optional[dict[str, Any]], pg_entry: Optional[dict[str, Any]]) -> str:
    parts: list[str] = []
    if profile.get("headline"):
        parts.append(str(profile["headline"]))
    for entry in (ug_entry, pg_entry):
        if entry and entry.get("college"):
            parts.append(f"{entry.get('course', '')} {entry.get('branch', '')} {entry['college']}".strip())
    if profile.get("past_companies"):
        parts.append("Past: " + ", ".join(profile["past_companies"]))
    if profile.get("skills"):
        parts.append("Skills: " + ", ".join(profile["skills"]))
    if profile.get("interests"):
        parts.append("Interests: " + ", ".join(profile["interests"]))
    return " ".join(parts).strip() or str(profile.get("name") or "startup engineer")


def rank_matches(
    profile: dict[str, Any],
    candidates: list[dict[str, Any]],
    limit: int = 100,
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

    query_text = _profile_to_query_text(profile, ug_entry, pg_entry)
    user_query_tokens = _tokenize(
        " ".join(user_edu_tokens + user_past + user_skills + user_interests + [profile.get("headline") or ""])
    )

    # 1. Try vector retrieval (bge-small-en-v1.5 + cosine top-K=100), fallback to BM25
    mat, id_to_idx, model = _load_vector_index()
    vector_sims: dict[str, float] = {}
    retrieval_path = "bm25_fallback"

    if mat is not None and id_to_idx is not None and model is not None:
        try:
            q_vec = next(iter(model.embed([query_text])))
            q_vec = np.asarray(q_vec, dtype=np.float32)
            norm = np.linalg.norm(q_vec)
            if norm > 0:
                q_vec = q_vec / norm
            all_sims = mat @ q_vec  # cosine similarity for all embedded rows
            for p in candidates:
                idx = id_to_idx.get(p["id"])
                if idx is not None:
                    vector_sims[p["id"]] = float(max(0.0, all_sims[idx]))
            retrieval_path = "vector_bge_small"
        except Exception as exc:
            logger.warning("Vector embedding query failed (%s); falling back to BM25.", exc)
            vector_sims.clear()

    # Always compute BM25 as either primary (fallback) or lexical tie-breaker
    corpus = []
    for p in candidates:
        c = p["company"]
        doc_str = " ".join(
            [p["name"], p["role"], p.get("headline") or "", p.get("bio") or "", c["name"], c["sector"], c["description"]]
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

    logger.info(
        "rank_matches retrieval_path=%s candidates=%d query_len=%d",
        retrieval_path,
        len(candidates),
        len(query_text),
    )

    # 2. Re-rank with rule-based signals + semantic/BM25 similarity
    ranked: list[dict[str, Any]] = []
    for idx, p in enumerate(candidates):
        c = p["company"]
        person_edu: list[str] = p["education"] or []

        edu_score = 0.0
        edu_reasons: list[str] = []
        edu_facts: list[str] = []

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

        for entry in (pg_entry, ug_entry):
            if entry and entry.get("branch"):
                branch = entry["branch"]
                target_text = " ".join(p["skills"] + p["interests"] + [p.get("bio") or ""])
                if branch.lower() in target_text.lower() or fuzz.partial_ratio(branch.lower(), target_text.lower()) >= 85:
                    edu_score += 8.0
                    edu_reasons.append(f"Shared academic branch focus: {branch}")
                    edu_facts.append(f"Education (same_branch): {branch}")
                    break

        if pg_entry and len(person_edu) >= 2:
            edu_score += 4.0
            edu_facts.append(f"Education (same_degree_level): Postgraduate ({pg_entry.get('course')})")

        # Batch overlap only between two people's education dates (never company founding year)
        p_edu_struct = p.get("education_structured") or {}
        p_edu_years: list[int] = []
        if isinstance(p_edu_struct, dict):
            for key in ("ug", "pg"):
                blk = p_edu_struct.get(key)
                if isinstance(blk, dict) and blk.get("end_year"):
                    p_edu_years.append(int(blk["end_year"]))
        for entry in (pg_entry, ug_entry):
            if entry and entry.get("end_year") and p_edu_years:
                u_yr = int(entry["end_year"])
                matched_p_yr = next((py for py in p_edu_years if abs(u_yr - py) <= 2), None)
                if matched_p_yr is not None:
                    edu_score += 4.0
                    edu_facts.append(f"Education (overlapping_years): {u_yr} ~ {matched_p_yr}")
                    break

        past_hits = _fuzzy_overlap(user_past, p["past_companies"] + [c["name"]], threshold=86)
        skill_hits = _fuzzy_overlap(user_skills, p["skills"] + c["tags"], threshold=82)
        skill_lower_set = {s.lower() for s in skill_hits}
        raw_interest_hits = _fuzzy_overlap(
            user_interests + user_skills,
            p["interests"] + [c["sector"]] + c["tags"],
            threshold=80,
        )
        # Do not repeat a skill in Domain/Interest
        interest_hits = [ih for ih in raw_interest_hits if ih.lower() not in skill_lower_set]

        bm25_norm = float(bm25_scores[idx]) / max_bm25
        vec_sim = vector_sims.get(p["id"], 0.0)
        semantic_component = (vec_sim * 26.0) if vector_sims else (bm25_norm * 24.0)

        raw_score = (
            min(edu_score, 40.0)
            + min(len(past_hits), 2) * 20.0
            + min(len(skill_hits), 4) * 9.0
            + min(len(interest_hits), 3) * 8.0
            + semantic_component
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

        is_weak = len(reasons) == 0
        if is_weak:
            reasons.append(
                f"Weak match — {c['sector']} startup ({c['stage']}) in {c['hq_city']}"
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
            "is_synthetic": bool(p.get("is_synthetic")),
            "match_tier": "weak" if is_weak else "strong",
        })

    # Rank real-tier results cleanly before synthetic demo results, each sorted by score desc
    real_ranked = sorted([r for r in ranked if not r["is_synthetic"]], key=lambda x: x["score"], reverse=True)
    demo_ranked = sorted([r for r in ranked if r["is_synthetic"]], key=lambda x: x["score"], reverse=True)

    combined = real_ranked + demo_ranked
    # Guarantee at least top 50 when DB has rows (never return empty)
    effective_limit = max(limit, min(50, len(combined)))
    return combined[:effective_limit]
