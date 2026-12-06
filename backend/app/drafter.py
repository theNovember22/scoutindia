from __future__ import annotations

from typing import Any, Literal, Optional
from .matcher import rank_matches


def draft_grounded_email(
    profile: dict[str, Any],
    person: dict[str, Any],
    tone: Literal["warm", "concise", "technical"] = "warm",
    length: Literal["short", "medium"] = "short",
    school_short_name: Optional[str] = None,
    signature: Optional[str] = None,
) -> dict[str, Any]:
    """Generate a personalized cold email strictly from verified shared facts."""
    match = rank_matches(profile, [person], limit=1)[0]
    shared_facts = match["shared_facts"]
    company = person["company"]
    first_name = person["name"].split()[0]
    user_name = profile.get("name") or "Candidate"

    raw_edu = profile.get("education")
    user_edu: list[str] = []
    if isinstance(raw_edu, dict):
        if raw_edu.get("has_pg") and raw_edu.get("pg") and raw_edu["pg"].get("college"):
            pg = raw_edu["pg"]
            user_edu.append(f"{pg.get('course', 'PG')} at {pg['college']}")
        if raw_edu.get("ug") and raw_edu["ug"].get("college"):
            ug = raw_edu["ug"]
            user_edu.append(f"{ug.get('course', 'UG')} at {ug['college']}")
    elif isinstance(raw_edu, list):
        user_edu = raw_edu

    user_past = profile.get("past_companies") or []
    user_skills = profile.get("skills") or []

    # Build grounded hook strictly from verified shared facts
    edu_shared = [
        f.split(": ", 1)[1]
        for f in shared_facts
        if f.startswith("Education (same_college):")
    ]
    group_shared = [
        f.split(": ", 1)[1]
        for f in shared_facts
        if f.startswith("Education (same_college_group):")
    ]
    past_shared = [f.replace("Past company: ", "") for f in shared_facts if f.startswith("Past company: ")]
    skill_shared = [f.replace("Skill/Stack: ", "") for f in shared_facts if f.startswith("Skill/Stack: ")]
    domain_shared = [f.replace("Domain/Interest: ", "") for f in shared_facts if f.startswith("Domain/Interest: ")]

    hook_parts: list[str] = []
    if edu_shared:
        hook_parts.append(f"fellow {edu_shared[0]} alum")
    elif group_shared:
        hook_parts.append(f"fellow {group_shared[0]} grad")
    if past_shared:
        hook_parts.append(f"having worked at {past_shared[0]}")
    if skill_shared:
        hook_parts.append(f"building with {', '.join(skill_shared[:2])}")

    # Honest neutral intro if fewer than 2 verified shared facts
    if len(shared_facts) >= 2 and hook_parts:
        hook_line = f"I'm reaching out as a {' and '.join(hook_parts[:2])} who has been closely following {company['name']}'s work in {company['sector']}."
    else:
        hook_line = f"I've been following {company['name']}'s work in {company['sector']} ({company['hq_city']}) and wanted to reach out directly."

    # Background line strictly from user's verified profile
    bg_bits: list[str] = []
    if user_edu:
        bg_bits.append(user_edu[0])
    if user_past:
        bg_bits.append(f"previously at {user_past[0]}")
    if user_skills:
        bg_bits.append(f"working across {', '.join(user_skills[:4])}")
    bg_line = f"A quick note on me: I'm {' — '.join(bg_bits)}." if bg_bits else ""

    if tone == "concise":
        subject = f"{user_name} <> {company['name']} — Full-Stack / AI Intern"
        body = (
            f"Hi {first_name},\n\n"
            f"{hook_line}\n\n"
            f"{bg_line}\n\n"
            f"Would love to contribute to {company['name']} as a Full-Stack / Founding Intern. "
            f"Open to a quick 10-minute chat this week?\n\n"
            f"Best,\n{user_name}"
        )
    elif tone == "technical":
        stack_str = ", ".join(skill_shared[:3] or user_skills[:3] or ["Python", "TypeScript"])
        subject = f"Building with {stack_str} — {company['name']}"
        body = (
            f"Hi {first_name},\n\n"
            f"{hook_line}\n\n"
            f"{bg_line} Given {company['name']}'s focus on {company['description'].rstrip('.')}, "
            f"I'd love to bring hands-on shipping speed in {stack_str} to your team.\n\n"
            f"If you're open to a founding/full-stack intern who ships end-to-end, I'd be glad to share a quick demo of recent work.\n\n"
            f"Best,\n{user_name}"
        )
    else:  # warm
        if school_short_name:
            subject = f"{school_short_name} student interested in {company['name']}"
        elif edu_shared:
            subject = f"Quick note from a {edu_shared[0]} builder — {company['name']}"
        else:
            subject = f"Inspired by {company['name']} — {user_name}"
        body = (
            f"Hi {first_name},\n\n"
            f"{hook_line}\n\n"
            f"{bg_line}\n\n"
            f"I'd love to learn if there's room for a hungry Full-Stack / AI Intern to help ship product at {company['name']}. "
            f"Happy to send over a 2-minute Loom or jump on a brief call whenever convenient.\n\n"
            f"Warmly,\n{user_name}"
        )

    if signature and signature.strip():
        body = f"{body.rstrip()}\n{signature.strip()}"

    if length == "medium" and domain_shared:
        extra = f"\n\nSpecifically, your focus on {', '.join(domain_shared[:2])} resonates strongly with the problems I want to spend my next 6 months solving."
        body = body.replace("\n\nBest,", f"{extra}\n\nBest,").replace("\n\nWarmly,", f"{extra}\n\nWarmly,")

    # Clean up any double blank lines if bg_line was empty
    body = "\n".join(line for line in body.splitlines() if line != "" or True)
    while "\n\n\n" in body:
        body = body.replace("\n\n\n", "\n\n")

    return {
        "person_id": person["id"],
        "person_name": person["name"],
        "company_name": company["name"],
        "subject": subject,
        "body": body.strip(),
        "shared_facts_used": shared_facts,
        "test_mode_only": True,
        "is_synthetic": bool(person.get("is_synthetic")),
        "demo_notice": None,
    }
