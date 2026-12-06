from __future__ import annotations

from typing import Any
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


def rank_matches(
    profile: dict[str, Any],
    candidates: list[dict[str, Any]],
    limit: int = 40,
) -> list[dict[str, Any]]:
    if not candidates:
        return []

    user_edu = profile.get("education", [])
    user_past = profile.get("past_companies", [])
    user_skills = profile.get("skills", [])
    user_interests = profile.get("interests", [])

    user_query_tokens = _tokenize(
        " ".join(user_edu + user_past + user_skills + user_interests + [profile.get("headline") or ""])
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
        edu_hits = _fuzzy_overlap(user_edu, p["education"], threshold=88)
        past_hits = _fuzzy_overlap(user_past, p["past_companies"] + [c["name"]], threshold=86)
        skill_hits = _fuzzy_overlap(user_skills, p["skills"] + c["tags"], threshold=82)
        interest_hits = _fuzzy_overlap(
            user_interests + user_skills,
            p["interests"] + [c["sector"]] + c["tags"],
            threshold=80,
        )

        bm25_norm = float(bm25_scores[idx]) / max_bm25  # 0..1

        raw_score = (
            min(len(edu_hits), 2) * 22.0
            + min(len(past_hits), 2) * 20.0
            + min(len(skill_hits), 4) * 9.0
            + min(len(interest_hits), 3) * 8.0
            + bm25_norm * 24.0
        )
        # Small boost for Seed/Series A/B where founders are most reachable
        if c["stage"] in ("Seed", "Series A", "Bootstrapped"):
            raw_score += 5.0

        score = int(max(12, min(99, round(raw_score))))

        reasons: list[str] = []
        shared_facts: list[str] = []

        if edu_hits:
            reasons.append(f"Shared alma mater: {', '.join(edu_hits)}")
            shared_facts.extend([f"Education: {e}" for e in edu_hits])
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
