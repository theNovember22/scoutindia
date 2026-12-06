from __future__ import annotations

import io
import re
from typing import Any

import pdfplumber
from docx import Document

SKILLS_TAXONOMY: list[str] = [
    "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "FastAPI",
    "Django", "Flask", "Go", "Golang", "Rust", "Java", "C++", "Haskell", "Ruby on Rails",
    "PostgreSQL", "MySQL", "MongoDB", "Redis", "ClickHouse", "SQLite", "GraphQL", "REST API",
    "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Terraform", "CI/CD", "Linux",
    "PyTorch", "TensorFlow", "Machine Learning", "Deep Learning", "NLP", "LLMs",
    "Computer Vision", "RAG", "AI Agents", "MLOps", "OpenTelemetry", "Distributed Systems",
    "System Architecture", "Product Management", "Product Design", "UI/UX Design",
    "Tailwind CSS", "Framer Motion", "Fintech", "Payments", "UPI", "Open Source",
    "Data Engineering", "Spark", "Kafka", "B2B SaaS", "Developer Tools",
]

EDUCATION_PATTERNS: list[str] = [
    "IIT Bombay", "IIT Delhi", "IIT Madras", "IIT Kanpur", "IIT Kharagpur",
    "IIT Roorkee", "IIT Guwahati", "IIT Hyderabad", "IIT BHU", "IIT Jodhpur",
    "NIT Surathkal", "NIT Trichy", "NIT Warangal", "NIT Calicut", "NIT Rourkela", "NIT Bhopal",
    "BITS Pilani", "IIIT Hyderabad", "IIIT Bangalore", "IIIT Allahabad",
    "IIM Ahmedabad", "IIM Bangalore", "IIM Calcutta", "IIM Lucknow", "ISB Hyderabad",
    "IISc Bengaluru", "DTU", "NSIT", "Delhi Technological University",
    "Stanford University", "MIT", "Carnegie Mellon University", "UC Berkeley",
]

COMPANY_PATTERNS: list[str] = [
    "Google", "Microsoft", "Amazon", "Meta", "Flipkart", "Swiggy", "Zomato",
    "Razorpay", "Zerodha", "Postman", "Freshworks", "Zoho", "PhonePe", "CRED",
    "Meesho", "Groww", "InMobi", "Delhivery", "Uber", "Atlassian", "Adobe",
    "Oracle", "Cisco", "Qualcomm", "Intel", "McKinsey", "Bain", "BCG",
    "Microsoft Research", "AI4Bharat", "Hasura", "Appsmith", "ClearTax",
]

INTEREST_TAXONOMY: list[str] = [
    "AI Agents", "LLMs", "Developer Tools", "Open Source", "Fintech",
    "Digital Public Infrastructure", "B2B SaaS", "Distributed Systems",
    "Climate Tech", "Electric Vehicles", "SpaceTech", "HealthTech",
    "Quick Commerce", "Product Design", "Observability", "Cybersecurity",
    "Developer Experience", "Applied ML", "Voice AI", "Indic AI",
]

SAMPLE_CV_TEXT = """Aarav Sharma
aarav.sharma@example.com | Bengaluru, India | github.com/aaravsharma

SUMMARY
Founding-minded Full-Stack & AI Engineer (M.Tech CS, IIT Madras). Previously Software Engineer Intern at Razorpay and open-source contributor to TypeScript & Python developer tools. Passionate about AI Agents, Developer Experience, Fintech Infrastructure, and Open Source.

EDUCATION
M.Tech in Computer Science & Engineering, IIT Madras (2024 - 2026)
B.Tech in Computer Science, NIT Surathkal (2020 - 2024)

EXPERIENCE
Software Engineering Intern — Razorpay (May 2025 - Aug 2025)
- Built high-throughput UPI webhook verification microservices in Go and Python/FastAPI.
- Reduced p95 API latency by 28% using PostgreSQL query tuning and Redis caching.

Open Source Contributor — Hasura & Appsmith (2024 - Present)
- Contributed TypeScript and React UI builder components and GraphQL schema helpers.

SKILLS
Python, TypeScript, React, Next.js, FastAPI, Go, PostgreSQL, Redis, GraphQL, Docker, Kubernetes, LLMs, AI Agents, OpenTelemetry, Distributed Systems, Open Source

INTERESTS
AI Agents, Developer Tools, Open Source, Fintech, Developer Experience, Observability
"""


def extract_text_from_file(filename: str, content: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        parts: list[str] = []
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages[:10]:
                txt = page.extract_text() or ""
                if txt:
                    parts.append(txt)
        return "\n".join(parts)
    if lower.endswith(".docx"):
        doc = Document(io.BytesIO(content))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    return content.decode("utf-8", errors="ignore")


def _match_terms(text: str, terms: list[str]) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    for term in terms:
        pattern = r"(?<![a-z0-9])" + re.escape(term.lower()) + r"(?![a-z0-9])"
        if re.search(pattern, lower):
            found.append(term)
    return found


def parse_cv_text(text: str) -> dict[str, Any]:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    email_match = re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)
    email = email_match.group(0) if email_match else None

    name = "Candidate"
    for ln in lines[:4]:
        if "@" not in ln and "http" not in ln.lower() and len(ln.split()) <= 5:
            cleaned = re.sub(r"[^a-zA-Z\s.-]", "", ln).strip()
            if len(cleaned) >= 3:
                name = cleaned
                break

    education = _match_terms(text, EDUCATION_PATTERNS)
    past_companies = _match_terms(text, COMPANY_PATTERNS)
    skills = _match_terms(text, SKILLS_TAXONOMY)
    interests = _match_terms(text, INTEREST_TAXONOMY)

    # Fallback headline
    headline = None
    if education and skills:
        headline = f"{education[0]} | {', '.join(skills[:4])}"
    elif skills:
        headline = f"Builder skilled in {', '.join(skills[:4])}"

    return {
        "name": name,
        "email": email,
        "headline": headline,
        "education": education,
        "past_companies": past_companies,
        "skills": skills,
        "interests": interests,
        "raw_text": text[:20000],
    }
