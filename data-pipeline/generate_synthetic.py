"""Seeded generator for 1,000 synthetic Indian startup demo profiles.

Strictly uses reserved domains (@example.com / @demo.invalid), zero phone numbers,
and excludes all real founder names from the verified real tier.
"""

from __future__ import annotations

import random
from datetime import datetime, timezone
from typing import Any

from faker import Faker

COLLEGES_UG = [
    "IIT Bombay", "IIT Delhi", "IIT Madras", "IIT Kanpur", "IIT Kharagpur",
    "IIT Roorkee", "IIT Guwahati", "IIT Hyderabad", "NIT Trichy", "NIT Surathkal",
    "NIT Warangal", "NIT Calicut", "NIT Rourkela", "BITS Pilani", "BITS Goa",
    "IIIT Hyderabad", "IIIT Bangalore", "IIIT Delhi", "DTU Delhi", "NSUT Delhi",
    "Jadavpur University", "Anna University", "COEP Pune", "VJTI Mumbai",
    "VIT Vellore", "Manipal Institute of Technology", "RV College of Engineering",
    "PES University", "Thapar Institute", "Nirma University",
]

COLLEGES_PG = [
    "IIT Bombay", "IIT Delhi", "IIT Madras", "IISc Bengaluru",
    "IIM Ahmedabad", "IIM Bangalore", "IIM Calcutta", "ISB Hyderabad",
    "IIIT Hyderabad", "BITS Pilani", "NIT Trichy",
]

UG_COURSES = ["B.Tech", "B.E.", "B.Sc", "BCA"]
PG_COURSES = ["M.Tech", "M.S.", "MBA", "M.Sc"]

BRANCHES = [
    "Computer Science",
    "Computer Science & Engineering",
    "Information Technology",
    "Electronics & Communication",
    "Electrical Engineering",
    "Mechanical Engineering",
    "Artificial Intelligence",
    "Data Science",
    "Mathematics and Computing",
]

CITIES = ["Bengaluru", "Mumbai", "Delhi NCR", "Hyderabad", "Pune", "Chennai", "Kochi"]
SECTORS = ["AI/ML", "DevTools", "Fintech", "SaaS", "Consumer", "Climate", "HealthTech", "DeepTech", "Logistics/Commerce"]
STAGES = ["Seed", "Series A", "Series B", "Bootstrapped"]

SKILLS_POOL = [
    "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "FastAPI",
    "Go", "Rust", "PostgreSQL", "Redis", "ClickHouse", "GraphQL", "Docker",
    "Kubernetes", "PyTorch", "LLMs", "AI Agents", "MLOps", "OpenTelemetry",
    "Distributed Systems", "Product Management", "Product Design", "Open Source",
    "Payments", "UPI", "AWS", "Data Engineering",
]

INTERESTS_POOL = [
    "AI Agents", "LLMs", "Developer Tools", "Open Source", "Fintech",
    "Digital Public Infrastructure", "B2B SaaS", "Distributed Systems",
    "Climate Tech", "Electric Vehicles", "HealthTech", "Observability",
    "Developer Experience", "Applied ML", "Voice AI", "Indic AI",
]

COMPANY_PREFIXES = [
    "Vayu", "Nava", "Kala", "Prana", "Surya", "Tarka", "Drishti", "Setu",
    "Niti", "Aether", "Kinetix", "Verve", "Pulse", "Stack", "Flow", "Grid",
    "Loom", "Vector", "Orbit", "Metric", "Signal", "Relay", "Forge", "Apex",
]
COMPANY_SUFFIXES = [
    "Labs", "AI", "Pay", "Cloud", "Stack", "Works", "Tech", "Systems",
    "HQ", "Ops", "Health", "Grid", "Metrics", "Flow", "Data",
]

ROLES = [
    "Co-founder & CEO",
    "Co-founder & CTO",
    "Founder",
    "Founding Engineer",
    "VP Engineering",
    "Head of Product",
]

PAST_COMPANIES = [
    "Flipkart", "Razorpay", "Zerodha", "Swiggy", "Zomato", "Postman",
    "Freshworks", "Zoho", "PhonePe", "CRED", "Meesho", "Microsoft",
    "Google", "Amazon", "Atlassian", "Uber", "InMobi", "Delhivery",
]


def generate_synthetic_dataset(
    count: int = 1000,
    excluded_names: set[str] | None = None,
    seed: int = 42,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    rng = random.Random(seed)
    fake = Faker("en_IN")
    fake.seed_instance(seed)

    excluded = {n.lower().strip() for n in (excluded_names or set())}
    now_iso = datetime.now(timezone.utc).isoformat()

    companies: list[dict[str, Any]] = []
    people: list[dict[str, Any]] = []
    used_names: set[str] = set()
    used_company_names: set[str] = set()

    for idx in range(1, count + 1):
        # Generate unique fictional company
        while True:
            cname = f"{rng.choice(COMPANY_PREFIXES)}{rng.choice(COMPANY_SUFFIXES)} {idx}"
            if cname not in used_company_names:
                used_company_names.add(cname)
                break

        cid = f"demo-co-{idx:04d}"
        sector = rng.choice(SECTORS)
        stage = rng.choice(STAGES)
        city = rng.choice(CITIES)
        founded_year = rng.randint(2016, 2025)
        tags = rng.sample(SKILLS_POOL, k=4)

        company = {
            "id": cid,
            "name": cname,
            "website": f"https://{cid}.example.com",
            "sector": sector,
            "stage": stage,
            "hq_city": city,
            "founded_year": founded_year,
            "description": f"Demo {sector} startup in {city} building {tags[0].lower()} and {tags[1].lower()} products.",
            "tags": [sector.lower(), city.lower().replace(" ", "-")] + [t.lower().replace(" ", "-") for t in tags[:3]],
            "source_urls": [],
            "is_synthetic": True,
            "retrieved_at": now_iso,
        }
        companies.append(company)

        # Generate unique fictional person (never colliding with real founders)
        while True:
            pname = fake.name()
            if pname.lower().strip() not in excluded and pname not in used_names:
                used_names.add(pname)
                break

        ug_college = rng.choice(COLLEGES_UG)
        ug_course = rng.choice(UG_COURSES)
        ug_branch = rng.choice(BRANCHES)
        ug_start = rng.randint(2008, 2020)
        ug_end = ug_start + 4

        has_pg = rng.random() < 0.35
        pg_obj = None
        edu_list = [ug_college]
        if has_pg:
            pg_college = rng.choice(COLLEGES_PG)
            pg_course = rng.choice(PG_COURSES)
            pg_start = ug_end + rng.randint(0, 2)
            pg_end = pg_start + 2
            pg_obj = {
                "college": pg_college,
                "course": pg_course,
                "branch": ug_branch,
                "start_year": pg_start,
                "end_year": pg_end,
                "ongoing": False,
            }
            if pg_college not in edu_list:
                edu_list.append(pg_college)

        edu_structured = {
            "ug": {
                "college": ug_college,
                "course": ug_course,
                "branch": ug_branch,
                "start_year": ug_start,
                "end_year": ug_end,
                "ongoing": False,
            },
            "has_pg": has_pg,
            "pg": pg_obj,
        }

        past_cos = rng.sample(PAST_COMPANIES, k=rng.randint(1, 2))
        skills = rng.sample(SKILLS_POOL, k=rng.randint(4, 7))
        interests = rng.sample(INTERESTS_POOL, k=rng.randint(2, 4))
        role = rng.choice(ROLES)
        years_exp = max(1, 2026 - ug_end)

        work_history = [
            {"company": cname, "role": role, "start_year": founded_year, "end_year": None}
        ]
        prev_end = founded_year
        for pc in past_cos:
            prev_start = max(ug_end, prev_end - rng.randint(1, 3))
            work_history.append({"company": pc, "role": "Software Engineer", "start_year": prev_start, "end_year": prev_end})
            prev_end = prev_start

        first_slug = pname.lower().split()[0]
        email_domain = "example.com" if idx % 2 == 0 else "demo.invalid"
        person = {
            "id": f"demo-person-{idx:04d}",
            "company_id": cid,
            "name": pname,
            "role": role,
            "headline": f"{role} @ {cname} | {ug_college} | Ex-{past_cos[0]}",
            "bio": f"Synthetic demo profile: {role} at {cname} ({sector}, {city}). {ug_course} in {ug_branch} from {ug_college}; previously at {', '.join(past_cos)}.",
            "years_experience": years_exp,
            "work_history": work_history,
            "education": edu_list,
            "education_structured": edu_structured,
            "past_companies": past_cos,
            "skills": skills,
            "interests": interests,
            "public_profile_url": None,
            "source_urls": [],
            "email_guess": f"{first_slug}.{idx}@{email_domain}",
            "email_status": "unverified",
            "email_confidence": 0.0,
            "mx_provider": None,
            "is_synthetic": True,
            "retrieved_at": now_iso,
        }
        people.append(person)

    return companies, people
