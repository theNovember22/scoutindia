from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator

MAX_EDU_YEAR = datetime.now().year + 6


class EducationEntry(BaseModel):
    college: str = Field(..., min_length=1, max_length=180)
    course: str = Field(..., min_length=1, max_length=80)
    branch: Optional[str] = Field(default=None, max_length=120)
    start_year: Optional[int] = Field(default=None, ge=1990, le=MAX_EDU_YEAR)
    end_year: Optional[int] = Field(default=None, ge=1990, le=MAX_EDU_YEAR)
    ongoing: bool = False

    @model_validator(mode="after")
    def validate_years(self) -> "EducationEntry":
        if self.start_year is not None and self.end_year is not None:
            if self.start_year > self.end_year:
                raise ValueError("start_year must be less than or equal to end_year")
        return self


class EducationInfo(BaseModel):
    ug: Optional[EducationEntry] = None
    has_pg: bool = False
    pg: Optional[EducationEntry] = None

    @model_validator(mode="after")
    def enforce_has_pg(self) -> "EducationInfo":
        if not self.has_pg:
            self.pg = None
        return self


class ProfileCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: Optional[str] = Field(default=None, max_length=160)
    headline: Optional[str] = Field(default=None, max_length=240)
    education: EducationInfo = Field(default_factory=EducationInfo)
    past_companies: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    target_roles: list[str] = Field(default_factory=lambda: ["Founding Engineer", "Full-Stack Intern", "AI Engineer"])
    raw_text: Optional[str] = Field(default=None, max_length=25000)


class ProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[str] = Field(default=None, max_length=160)
    headline: Optional[str] = Field(default=None, max_length=240)
    education: Optional[EducationInfo] = None
    past_companies: Optional[list[str]] = None
    skills: Optional[list[str]] = None
    interests: Optional[list[str]] = None
    target_roles: Optional[list[str]] = None


class ProfileOut(BaseModel):
    id: str
    name: str
    email: Optional[str] = None
    headline: Optional[str] = None
    education: EducationInfo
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
    is_synthetic: bool = False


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
    is_synthetic: bool = False
    match_tier: Literal["strong", "weak"] = "strong"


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
    is_synthetic: bool = False
    company: CompanyOut


class EmailDraftRequest(BaseModel):
    profile_id: str
    person_id: str
    tone: Literal["warm", "concise", "technical"] = "warm"
    length: Literal["short", "medium"] = "short"
    profile: Optional[ProfileCreate] = None


class EmailDraftResponse(BaseModel):
    person_id: str
    person_name: str
    company_name: str
    subject: str
    body: str
    shared_facts_used: list[str]
    test_mode_only: bool = True
    is_synthetic: bool = False
    demo_notice: Optional[str] = None


class EmailSendRequest(BaseModel):
    profile_id: str
    person_id: str
    to_email: str = Field(..., min_length=3, max_length=160)
    subject: str = Field(..., min_length=1, max_length=240)
    body: str = Field(..., min_length=1, max_length=5000)
    profile_email: Optional[str] = Field(default=None, max_length=160)
    sender_name: Optional[str] = Field(default=None, max_length=120)


class EmailSendResponse(BaseModel):
    delivered: bool
    mode: Literal["brevo", "smtp", "resend", "simulated"]
    recipient: str
    provider_message_id: Optional[str] = None
    test_mode_guard: str
    message: str


class VerifyStartRequest(BaseModel):
    profile_id: str
    email: str = Field(..., min_length=3, max_length=160)
    website_url: str = Field(default="", max_length=200)  # honeypot: must stay empty
    pow_ts: str = Field(..., min_length=1, max_length=32)
    pow_nonce: str = Field(..., min_length=1, max_length=32)


class VerifyConfirmRequest(BaseModel):
    profile_id: str
    email: str = Field(..., min_length=3, max_length=160)
    code: str = Field(..., min_length=6, max_length=6)


class TestAddressCreate(BaseModel):
    profile_id: str
    email: str = Field(..., min_length=3, max_length=160)


class TestAddressConfirm(BaseModel):
    profile_id: str
    email: str = Field(..., min_length=3, max_length=160)
    code: str = Field(..., min_length=6, max_length=6)


class TestAddressOut(BaseModel):
    id: str
    profile_id: str
    email: str
    confirmed: bool
    created_at: str
    confirmed_at: Optional[str] = None


OutreachStatus = Literal[
    "Shortlisted",
    "Drafted",
    "Sent",
    "Replied",
    "Opened/Replied",
    "Follow-up",
    "Meeting",
    "Closed",
]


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
    followup_date: Optional[str] = None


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
    followup_date: Optional[str] = None
    provider_message_id: Optional[str] = None
    updated_at: str
    created_at: str


class HealthResponse(BaseModel):
    status: str
    companies_count: int
    people_count: int
    real_companies_count: int = 0
    real_people_count: int = 0
    demo_companies_count: int = 0
    demo_people_count: int = 0
    test_mode_enforced: bool
    user_db_dialect: str
    mail_driver: str = "simulated"


class UserSettingsIn(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=120)
    test_email: Optional[str] = Field(default=None, max_length=160)
    school_short_name: Optional[str] = Field(default=None, max_length=80)
    affiliations_enabled: bool = False
    signature: str = Field(default="", max_length=500)
    daily_batch_size: int = Field(default=10, ge=1, le=50)
    default_tone: Literal["warm", "concise", "technical"] = "warm"
    followup_days: int = Field(default=4, ge=1, le=30)


class UserSettingsOut(UserSettingsIn):
    profile_id: str
    updated_at: str


class MeetingCreate(BaseModel):
    profile_id: str
    person_id: str
    date: str = Field(..., min_length=8, max_length=20)
    time: str = Field(..., min_length=3, max_length=20)
    meeting_link: Optional[str] = Field(default=None, max_length=300)
    notes: str = Field(default="", max_length=2000)


class MeetingUpdate(BaseModel):
    date: Optional[str] = Field(default=None, max_length=20)
    time: Optional[str] = Field(default=None, max_length=20)
    meeting_link: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=2000)


class MeetingOut(BaseModel):
    id: str
    profile_id: str
    person_id: str
    person_name: str
    company_name: str
    date: str
    time: str
    meeting_link: Optional[str] = None
    notes: str
    created_at: str
    updated_at: str


class BatchGenerateRequest(BaseModel):
    profile_id: str
    size: Optional[int] = Field(default=None, ge=1, le=50)
    person_ids: Optional[list[str]] = None


class BatchGenerateResponse(BaseModel):
    profile_id: str
    batch_date: str
    target_size: int
    added_count: int
    items: list[MatchItem]


class MessageThreadOut(BaseModel):
    person_id: str
    person_name: str
    person_role: str
    company_name: str
    company_sector: str
    status: OutreachStatus
    subject: Optional[str] = None
    body: Optional[str] = None
    notes: str
    followup_date: Optional[str] = None
    updated_at: str


class WeeklyPoint(BaseModel):
    day: str
    sent: int
    replied: int


class DashboardStatsOut(BaseModel):
    total_contacts: int
    contacts_reached: int
    replies: int
    response_rate: int
    meetings_booked: int
    batch_completed: int
    batch_target: int
    weekly_activity: list[WeeklyPoint]
    top_suggested: list[MatchItem]
