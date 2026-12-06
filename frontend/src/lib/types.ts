export type OutreachStatus =
  | "Drafted"
  | "Sent"
  | "Opened/Replied"
  | "Follow-up"
  | "Closed";

export interface EducationEntry {
  college: string;
  course: string;
  branch: string | null;
  start_year: number | null;
  end_year: number | null;
  ongoing: boolean;
}

export interface EducationInfo {
  ug: EducationEntry | null;
  has_pg: boolean;
  pg: EducationEntry | null;
}

export interface Profile {
  id: string;
  name: string;
  email: string | null;
  headline: string | null;
  education: EducationInfo;
  past_companies: string[];
  skills: string[];
  interests: string[];
  target_roles: string[];
  created_at: string;
  updated_at: string;
}

export interface Company {
  id: string;
  name: string;
  website: string;
  sector: string;
  stage: string;
  hq_city: string;
  founded_year: number | null;
  description: string;
  tags: string[];
  source_urls: string[];
  is_synthetic?: boolean;
}

export interface MatchItem {
  person_id: string;
  name: string;
  role: string;
  company: Company;
  score: number;
  reasons: string[];
  shared_facts: string[];
  email_guess: string | null;
  email_status: "verified" | "likely" | "unverified";
  email_confidence: number;
  is_synthetic?: boolean;
  match_tier?: "strong" | "weak";
}

export interface PersonDetail {
  id: string;
  name: string;
  role: string;
  bio: string | null;
  education: string[];
  past_companies: string[];
  skills: string[];
  interests: string[];
  public_profile_url: string | null;
  source_urls: string[];
  email_guess: string | null;
  email_status: "verified" | "likely" | "unverified";
  email_confidence: number;
  mx_provider: string | null;
  is_synthetic?: boolean;
  company: Company;
}

export interface EmailDraft {
  person_id: string;
  person_name: string;
  company_name: string;
  subject: string;
  body: string;
  shared_facts_used: string[];
  test_mode_only: boolean;
  is_synthetic?: boolean;
  demo_notice?: string | null;
}

export interface EmailSendResult {
  delivered: boolean;
  mode: "smtp" | "simulated";
  recipient: string;
  test_mode_guard: string;
  message: string;
}

export interface OutreachItem {
  id: string;
  profile_id: string;
  person_id: string;
  person_name: string;
  person_role: string;
  company_name: string;
  company_sector: string;
  status: OutreachStatus;
  subject: string | null;
  body: string | null;
  notes: string;
  updated_at: string;
  created_at: string;
}

export interface HealthStatus {
  status: string;
  companies_count: number;
  people_count: number;
  real_companies_count?: number;
  real_people_count?: number;
  demo_companies_count?: number;
  demo_people_count?: number;
  test_mode_enforced: boolean;
  user_db_dialect: string;
}
