from __future__ import annotations

import io
import re
from datetime import datetime
from typing import Any, Optional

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
    "NIT Goa", "National Institute of Technology Goa",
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
    "Oracle", "Cisco", "Qualcomm", "Intel", "McKinsey", "Bain", "BCG", "Infosys",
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
aarav.sharma@scoutindia-dev.org | Bengaluru, India | github.com/aaravsharma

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


UG_DEGREE_MAP: list[tuple[str, str]] = [
    (r"\b(?:b\.?\s*tech|bachelor\s+of\s+technology)\b", "B.Tech"),
    (r"\b(?:b\.?\s*e\.?|bachelor\s+of\s+engineering)\b", "B.E."),
    (r"\b(?:b\.?\s*sc|bachelor\s+of\s+science)\b", "B.Sc"),
    (r"\b(?:b\.?\s*c\.?\s*a|bachelor\s+of\s+computer\s+applications)\b", "BCA"),
    (r"\b(?:b\.?\s*b\.?\s*a|bachelor\s+of\s+business\s+administration)\b", "BBA"),
    (r"\b(?:b\.?\s*com|bachelor\s+of\s+commerce)\b", "B.Com"),
    (r"\b(?:b\.?\s*des|bachelor\s+of\s+design)\b", "B.Des"),
]

PG_DEGREE_MAP: list[tuple[str, str]] = [
    (r"\b(?:m\.?\s*tech|master\s+of\s+technology)\b", "M.Tech"),
    (r"\b(?:m\.?\s*s\.?|master\s+of\s+science)\b", "M.S."),
    (r"\b(?:m\.?\s*sc)\b", "M.Sc"),
    (r"\b(?:m\.?\s*b\.?\s*a|master\s+of\s+business\s+administration|pgdm)\b", "MBA"),
    (r"\b(?:m\.?\s*c\.?\s*a|master\s+of\s+computer\s+applications)\b", "MCA"),
    (r"\b(?:m\.?\s*e\.?|master\s+of\s+engineering)\b", "M.E."),
    (r"\b(?:ph\.?\s*d|doctorate)\b", "Ph.D"),
]

BRANCH_PATTERNS: list[str] = [
    "Computer Science and Engineering",
    "Computer Science & Engineering",
    "Computer Science",
    "Information Technology",
    "Electronics and Communication Engineering",
    "Electronics & Communication",
    "Electronics",
    "Electrical Engineering",
    "Mechanical Engineering",
    "Civil Engineering",
    "Chemical Engineering",
    "Artificial Intelligence",
    "Data Science",
    "Machine Learning",
    "Mathematics and Computing",
    "Aerospace Engineering",
    "Biotechnology",
]

SECTION_STOP_RE = re.compile(
    r"^(?:experience|work\s+experience|internships?|projects?|skills?|technical\s+skills|"
    r"achievements?|publications?|certifications?|positions?\s+of\s+responsibility|"
    r"extracurricular|interests?|summary|objective)\b",
    re.IGNORECASE,
)


def _extract_education_lines(text: str) -> list[str]:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    edu_idx = None
    for i, ln in enumerate(lines):
        clean_hdr = re.sub(r"[^a-zA-Z\s]", "", ln).strip().lower()
        if clean_hdr in ("education", "academic background", "academics", "qualifications", "educational qualifications"):
            edu_idx = i
            break
    if edu_idx is None:
        return lines
    collected: list[str] = []
    for ln in lines[edu_idx + 1 :]:
        if SECTION_STOP_RE.match(re.sub(r"^[^a-zA-Z]+", "", ln)):
            break
        collected.append(ln)
    return collected if collected else lines


def _extract_years(text: str) -> tuple[Optional[int], Optional[int], bool]:
    cur_year = datetime.now().year
    max_year = cur_year + 6
    ongoing = bool(re.search(r"\b(present|ongoing|current|pursuing|expected)\b", text, re.IGNORECASE))

    # Range: e.g. "2021 - 2025", "Aug 2021 – May 2025", "2024 - Present"
    range_m = re.search(
        r"(199\d|20[0-3]\d)\s*(?:[-–—to]+)\s*(199\d|20[0-3]\d|present|ongoing|current)",
        text,
        re.IGNORECASE,
    )
    if range_m:
        sy = int(range_m.group(1))
        end_raw = range_m.group(2).lower()
        ey: Optional[int] = None
        if end_raw.isdigit():
            ey = int(end_raw)
            if ey > cur_year:
                ongoing = True
        else:
            ongoing = True
        if not (1990 <= sy <= max_year):
            sy = None  # type: ignore[assignment]
        if ey is not None and not (1990 <= ey <= max_year):
            ey = None
        if sy is not None and ey is not None and sy > ey:
            sy, ey = ey, sy
        return sy, ey, ongoing

    # Expected / Class of YYYY or single year
    single_years = [int(y) for y in re.findall(r"\b(199\d|20[0-3]\d)\b", text)]
    single_years = [y for y in single_years if 1990 <= y <= max_year]
    if single_years:
        ey = single_years[-1]
        if ey > cur_year:
            ongoing = True
        return None, ey, ongoing

    return None, None, ongoing


def _extract_college(chunk: str) -> Optional[str]:
    matched = _match_terms(chunk, EDUCATION_PATTERNS)
    if matched:
        return matched[0]
    # Look for a segment containing University / Institute / College / School
    for seg in re.split(r"[|\n]", chunk):
        s = seg.strip()
        if re.search(r"\b(university|institute|college|school|academy|iit|nit|iiit|bits|iim)\b", s, re.IGNORECASE):
            # Strip leading degree/branch prefix (e.g. "B.Tech. CH ", "M.Tech. CSE ")
            s = re.sub(
                r"^(?:b\.?\s*tech|m\.?\s*tech|b\.?\s*e\.?|m\.?\s*e\.?|b\.?\s*sc|m\.?\s*sc|mba|bca|mca)\b\.?\s*(?:in\s+)?(?:[A-Z]{2,5}\b\.?\s*)?",
                "",
                s,
                flags=re.IGNORECASE,
            ).strip()
            # Strip trailing year ranges, GPA, or decimal numbers (e.g. "8.99")
            s = re.sub(r"\(?\s*(?:199\d|20[0-3]\d).*$", "", s).strip(" ,-|–—")
            s = re.sub(r"\b(?:cgpa|gpa|percentage)\b.*$", "", s, flags=re.IGNORECASE).strip(" ,-|–—")
            s = re.sub(r"\s+\d{1,2}\.\d{1,2}$", "", s).strip(" ,-|–—")
            if 3 <= len(s) <= 140:
                return s
    return None


def _extract_branch(chunk: str) -> Optional[str]:
    matched = _match_terms(chunk, BRANCH_PATTERNS)
    if matched:
        return max(matched, key=len)
    if re.search(r"\bCSE\b", chunk):
        return "Computer Science & Engineering"
    if re.search(r"\bECE\b", chunk):
        return "Electronics & Communication"
    if re.search(r"\bEEE\b", chunk):
        return "Electrical Engineering"
    if re.search(r"\b(?:CH|CHE)\b", chunk):
        return "Chemical Engineering"
    m = re.search(
        r"(?:b\.?\s*tech|m\.?\s*tech|b\.?\s*e\.?|m\.?\s*s\.?|b\.?\s*sc|m\.?\s*sc|bachelor|master)[^,\n]*?\s+(?:in|-)\s+([A-Za-z &/]{3,60})",
        chunk,
        re.IGNORECASE,
    )
    if m:
        candidate = re.sub(r"\(?\s*(?:199\d|20[0-3]\d).*$", "", m.group(1)).strip(" ,.-()")
        candidate = re.split(r"\b(?:from|at|iit|nit|iiit|university|institute|college)\b", candidate, flags=re.IGNORECASE)[0].strip(" ,.-")
        if 3 <= len(candidate) <= 80:
            return candidate
    return None


def parse_education_structured(text: str) -> dict[str, Any]:
    """Parse structured UG and PG education blocks from resume text."""
    edu_lines = _extract_education_lines(text)
    ug_entry: Optional[dict[str, Any]] = None
    pg_entry: Optional[dict[str, Any]] = None

    # Group lines into candidate chunks (current line + next line for multi-line entries)
    i = 0
    while i < len(edu_lines):
        line = edu_lines[i]
        next_line = edu_lines[i + 1] if i + 1 < len(edu_lines) else ""
        two_line = f"{line}\n{next_line}" if next_line else line

        found_pg: Optional[str] = None
        for pat, label in PG_DEGREE_MAP:
            if re.search(pat, line, re.IGNORECASE):
                found_pg = label
                break

        found_ug: Optional[str] = None
        if not found_pg:
            for pat, label in UG_DEGREE_MAP:
                if re.search(pat, line, re.IGNORECASE):
                    found_ug = label
                    break

        if found_pg and pg_entry is None:
            chunk = two_line if not _extract_college(line) else line
            college = _extract_college(chunk)
            if college:
                sy, ey, ongoing = _extract_years(chunk)
                pg_entry = {
                    "college": college,
                    "course": found_pg,
                    "branch": _extract_branch(chunk),
                    "start_year": sy,
                    "end_year": ey,
                    "ongoing": ongoing,
                }
                i += 2 if chunk == two_line and next_line else 1
                continue

        if found_ug and ug_entry is None:
            chunk = two_line if not _extract_college(line) else line
            college = _extract_college(chunk)
            if college:
                sy, ey, ongoing = _extract_years(chunk)
                ug_entry = {
                    "college": college,
                    "course": found_ug,
                    "branch": _extract_branch(chunk),
                    "start_year": sy,
                    "end_year": ey,
                    "ongoing": ongoing,
                }
                i += 2 if chunk == two_line and next_line else 1
                continue

        i += 1

    # Fallback: if no degree keyword matched, check for known college in edu_lines
    if ug_entry is None and pg_entry is None:
        joined = "\n".join(edu_lines)
        colleges = _match_terms(joined, EDUCATION_PATTERNS)
        if colleges:
            sy, ey, ongoing = _extract_years(joined)
            ug_entry = {
                "college": colleges[0],
                "course": "B.Tech",
                "branch": _extract_branch(joined),
                "start_year": sy,
                "end_year": ey,
                "ongoing": ongoing,
            }

    return {
        "ug": ug_entry,
        "has_pg": pg_entry is not None,
        "pg": pg_entry,
    }


def parse_cv_text(text: str) -> dict[str, Any]:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    email_match = re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)
    email = email_match.group(0) if email_match else None

    name = "Candidate"
    for ln in lines[:4]:
        if "@" not in ln and "http" not in ln.lower() and len(ln.split()) <= 5:
            cleaned = re.sub(r"[^a-zA-Z\s.-]", "", ln).strip(" .-|–—")
            if len(cleaned) >= 3:
                name = cleaned
                break

    education = parse_education_structured(text)
    past_companies = _match_terms(text, COMPANY_PATTERNS)
    skills = _match_terms(text, SKILLS_TAXONOMY)
    interests = _match_terms(text, INTEREST_TAXONOMY)

    # Fallback headline
    headline = None
    primary_college = (
        (education["pg"] or {}).get("college")
        if education.get("has_pg") and education.get("pg")
        else (education.get("ug") or {}).get("college")
    )
    if primary_college and skills:
        headline = f"{primary_college} | {', '.join(skills[:4])}"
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
