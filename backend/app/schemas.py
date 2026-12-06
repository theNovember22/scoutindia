from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class ProfileCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: Optional[str] = Field(default=None, max_length=160)
    headline: Optional[str] = Field(default=None, max_length=240)
    education: list[str] = Field(default_factory=list)
    past_companies: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    target_roles: list[str] = Field(default_factory=lambda: ["Founding Engineer", "Full-Stack Intern", "AI Engineer"])
    raw_text: Optional[str] = Field(default=None, max_length=25000)


class ProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[str] = Field(default=None, max_length=160)
    headline: Optional[str] = Field(default=None, max_length=240)
    education: Optional[list[str]] = None
    past_companies: Optional[list[str]] = None
    skills: Optional[list[str]] = None
    interests: Optional[list[str]] = None
    target_roles: Optional[list[str]] = None


class ProfileOut(BaseModel):
    id: str
    name: str
    email: Optional[str] = None
    headline: Optional[str] = None
    education: list[str]
    past_companies: list[str]
    skills: list[str]
    interests: list[str]
    target_roles: list[str]
    created_at: str
    updated_at: str


class CompanyOut(BaseModel):
    id: str
    name: str
    website: str
    sector: str
    stage: str
    hq_city: str
    founded_year: Optional[int] = None
    description: str
    tags: list[str]
    source_urls: list[str]


class MatchItem(BaseModel):
    person_id: str
    name: str
    role: str
    company: CompanyOut
    score: int = Field(..., ge=0, le=100)
    reasons: list[str]
    shared_facts: list[str]
    email_guess: Optional[str] = None
    email_status: str
    email_confidence: float


class PersonDetail(BaseModel):
    id: str
    name: str
    role: str
    bio: Optional[str] = None
    education: list[str]
    past_companies: list[str]
    skills: list[str]
    interests: list[str]
    public_profile_url: Optional[str] = None
    source_urls: list[str]
    email_guess: Optional[str] = None
    email_status: str
    email_confidence: float
    mx_provider: Optional[str] = None
    company: CompanyOut


class EmailDraftRequest(BaseModel):
    profile_id: str
    person_id: str
    tone: Literal["warm", "concise", "technical"] = "warm"
    length: Literal["short", "medium"] = "short"


class EmailDraftResponse(BaseModel):
    person_id: str
    person_name: str
    company_name: str
    subject: str
    body: str
    shared_facts_used: list[str]
    test_mode_only: bool = True


class EmailSendRequest(BaseModel):
    profile_id: str
    person_id: str
    to_email: str = Field(..., min_length=3, max_length=160)
    subject: str = Field(..., min_length=1, max_length=240)
    body: str = Field(..., min_length=1, max_length=8000)


class EmailSendResponse(BaseModel):
    delivered: bool
    mode: Literal["smtp", "simulated"]
    recipient: str
    test_mode_guard: str
    message: str


OutreachStatus = Literal["Drafted", "Sent", "Opened/Replied", "Follow-up", "Closed"]


class OutreachCreate(BaseModel):
    profile_id: str
    person_id: str
    status: OutreachStatus = "Drafted"
    subject: Optional[str] = None
    body: Optional[str] = None
    notes: str = ""


class OutreachUpdate(BaseModel):
    status: Optional[OutreachStatus] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    notes: Optional[str] = None


class OutreachOut(BaseModel):
    id: str
    profile_id: str
    person_id: str
    person_name: str
    person_role: str
    company_name: str
    company_sector: str
    status: OutreachStatus
    subject: Optional[str] = None
    body: Optional[str] = None
    notes: str
    updated_at: str
    created_at: str


class HealthResponse(BaseModel):
    status: str
    companies_count: int
    people_count: int
    test_mode_enforced: bool
    user_db_dialect: str
