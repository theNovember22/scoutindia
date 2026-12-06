# ScoutIndia — Precision Founder Outreach & Talent Matching for Indian Startups

> Modeled on [mpped.com](https://mpped.com) ("Mapped"), built for **product-led startups in India** with zero paid LLM APIs, **zero-hallucination grounded drafting**, **visitor OTP email verification**, and a server-enforced **Test Mode** send safeguard.
>
> - **Live Frontend:** https://frontend-beta-rosy-2751t54586.vercel.app
> - **Live Backend:** https://backend-sigma-two-66.vercel.app

---

## Table of Contents
1. [How We Built ScoutIndia (Step-by-Step)](#how-we-built-scoutindia-step-by-step)
2. [How the Website Works](#how-the-website-works)
3. [How to Map Real Recruiters to Signed-Up Candidates Using ScoutIndia](#how-to-map-real-recruiters-to-signed-up-candidates-using-scoutindia)
4. [Local Setup](#local-setup)
5. [Environment Variables & Deployment](#environment-variables--deployment)
6. [Data Sources & Limitations](#data-sources--limitations)

---

## How We Built ScoutIndia (Step-by-Step)

### Step 1: Curating & Enriching the Startup Dataset (`data-pipeline/`)
- Compiled **144 real Indian startups** and **158 founders/leaders** from public sources (Wikipedia REST API, GitHub Public API, and official `/about` and `/team` pages — zero scraping of LinkedIn, Wellfound, Crunchbase, or Apollo).
- Verified corporate mail servers with live DNS `MX` lookups via `dnspython` (`99.4%` valid MX) and inferred email patterns (`first@domain`, `first.last@domain`).
- Added **1,000 generated demo companies/profiles** (`is_synthetic` column in `data/startups.db`) to load-test ranking and batch outreach across **1,144 companies / 1,158 people**.

### Step 2: Building the Zero-LLM Resume Parser & Hybrid Matching Engine (`backend/app/`)
- **Resume Parsing (`POST /api/profile/upload`):** Extracts text from PDF (`pdfplumber`), DOCX (`python-docx`), or TXT resumes and parses education, past companies, skills, interests, and target roles into structured chips.
- **Hybrid Ranking (`POST /api/matches`):** Ranks all 1,158 profiles using BM25 (`rank-bm25`), fuzzy string similarity (`rapidfuzz`), and rule-based overlap scoring (same college, same branch, same batch, shared skills, shared past companies, target role fit) — returning explicit **"why relevant"** chips for every match.

### Step 3: Zero-Hallucination Grounded Email Drafter (`backend/app/drafter.py`)
- Built a deterministic template + fact-grounding engine (`POST /api/emails/draft`) that constructs cold emails **strictly from verified shared facts** between the candidate profile and the founder profile.
- Every generated email includes a **"Facts Used"** audit trail (`Why this draft`), tone controls (`warm`, `concise`, `technical`), and length controls (`short`, `medium`).

### Step 4: Mapped-Style Workspace UI & Auth (`frontend/src/`)
- Built a collapsible workspace shell in **Next.js + Tailwind CSS + Framer Motion** with light/dark themes, keyboard shortcuts (`/` to search, `g` then `p` for People), skeleton loaders, and toasts:
  - `/` — Landing & 30-second onboarding (resume upload, manual form, or **"Try with Sample CV"**)
  - `/dashboard` — Outreach stats, weekly activity chart, daily batch progress, top 5 suggested people
  - `/people` & `/people/[id]` — Ranked directory, match score rings, filters, bulk selection, **Daily Batch** panel, and full founder dossier
  - `/pipeline` — Kanban board & Table view (`Drafted` → `Sent` → `Opened/Replied` → `Follow-up` → `Closed`)
  - `/messages` — Grounded outreach threads & message logs
  - `/meetings` — Meeting scheduler with downloadable `.ics` calendar invites
  - `/profile` & `/account` — Profile chip editor, verified test addresses, data export (`GET /api/export`), and account deletion (`DELETE /api/me`)
- Integrated **Clerk** (`/sign-in`, `/sign-up`) and synced Clerk identity (`fullName`, `email`) into `WorkspaceProvider` so users don't manage two separate portals.

### Step 5: Visitor OTP Verification & Real Email Delivery (`backend/app/mailer.py`)
- Implemented a driver-based mailer (`MAIL_DRIVER`):
  - **Local Dev (`smtp`):** Local Python SMTP sink (`backend/dev-tools/smtp_sink.py` with web inbox on `:8025`) or Mailpit (`docker compose up -d`).
  - **Production (`brevo`):** Brevo HTTPS API (`300 emails/day` free tier, single-sender verification, no custom domain required).
- Added **visitor 6-digit OTP verification** (`POST /api/email/verify/start` & `POST /api/email/verify/confirm`) so any visitor can verify their own email and receive test drafts in their own inbox, while founders/contacts are strictly protected.

### Step 6: Neon Postgres Persistence & Vercel Deployment
- Connected **Neon Postgres** (`scoutindia-db`, via `DATABASE_URL` and `psycopg[binary]`) to `zaynvks-projects/backend` on Vercel so profiles, verified emails, OTP hashes, outreach, meetings, and daily batches persist across serverless containers.
- Deployed both `backend` and `frontend` to Vercel.

---

## How the Website Works

```mermaid
flowchart LR
  Visitor["Browser (Next.js + Clerk)"] -->|REST / JSON| API["FastAPI Backend (Vercel)"]
  API -->|Read-Only SQLite| SeedDB[("data/startups.db\n1,144 Startups · 1,158 People")]
  API -->|SQLAlchemy + psycopg| NeonDB[("Neon Postgres\nProfiles, OTPs, Outreach, Meetings")]
  API -->|HTTPS API| Brevo["Brevo Mailer\n(Verified Visitor Inbox Only)"]
```

### End-to-End Flow
1. **Onboarding & Profile Sync:** A visitor uploads a resume, fills the form, or loads the sample profile. Their profile is stored in Neon Postgres (`profiles` table) and cached in `localStorage`. If signed in via Clerk, their name and email sync automatically.
2. **Email Verification (OTP + Abuse Controls):**
   - Before sending test drafts, the visitor enters their email and clicks **Verify email**.
   - The browser solves a lightweight **Proof-of-Work** challenge (`pow_ts`, `pow_nonce`) and sends `POST /api/email/verify/start` (with a honeypot field `website_url`).
   - The backend hashes a 6-digit OTP (SHA-256, 10-minute expiry, max 5 attempts), stores it in `verified_test_emails`, and emails it via Brevo.
   - Confirming the code (`POST /api/email/verify/confirm`) marks that email as verified for that profile.
3. **Ranking & Daily Batch:** `POST /api/matches` scores the visitor against all 1,158 founders/profiles and returns ranked matches with shared-fact chips. Users can queue contacts into a daily batch (`POST /api/batch/generate`).
4. **Drafting & Safe Sending:**
   - Clicking **Write email** calls `POST /api/emails/draft`, pre-filling Subject and Body from verified shared facts.
   - Clicking **Send email** calls `POST /api/emails/send`. The server enforces:
     - Recipient **must** be in `verified_test_emails` (confirmed) for that profile (or `TEST_RECIPIENT_EMAIL`).
     - **Hard-blocked (`403`):** Any email present in the seeded `people` table, disposable domains (`mailinator.com`, etc.), or reserved/synthetic domains (`example.com`, `.invalid`).
     - **Rate limits & caps:** Max 3 OTPs/email/hr, 10 OTPs/IP/hr, 10 draft sends/email/day, and a global daily cap (`250/day`, below Brevo's `300/day` limit).
   - Successful sends automatically log the message in `outreach` (`status = "Sent"`, visible in **Pipeline** and **Messages**).

---

## How to Map Real Recruiters to Signed-Up Candidates Using ScoutIndia

Right now, ScoutIndia maps **1 Candidate → 1,158 Startup Founders**. Because the ranking engine, grounded drafter, Clerk auth, Neon Postgres schema, and Brevo OTP system are already modular, you can flip the graph to support **two-sided matching between real recruiters and candidates who sign up on ScoutIndia**:

### 1. Add Role-Based Accounts (Candidate vs. Recruiter)
- Use **Clerk** user metadata (`publicMetadata.role = "candidate" | "recruiter"`) and add a `role` column + `discoverable` boolean to `ProfileRow` in `backend/app/db.py`.
- **Candidates** who sign up and opt in (`discoverable = true`) are indexed into a live Postgres-backed candidate pool (education, batch, skills, past companies, target roles, resume summary).
- **Recruiters** sign up and verify their **company work email** using ScoutIndia's existing OTP verification flow (`/api/email/verify/start` + `/confirm`), plus a non-free-provider domain check (blocking `@gmail.com` / `@yahoo.com` for recruiter accounts, or matching their domain against `companies.website` in `startups.db`).

### 2. Run the Existing Matching Engine in Reverse (`Recruiter ↔ Candidate`)
- ScoutIndia's scoring logic (`backend/app/matcher.py`) compares two structured profiles (`education`, `past_companies`, `skills`, `interests`, `target_roles`).
- Create a `JobRequirementRow` (or `RecruiterProfileRow`) table in Neon Postgres storing the recruiter's company, role title, required skills, preferred pedigree/experience, and location.
- Reuse the exact same BM25 + `rapidfuzz` + overlap scorer to rank **signed-up candidates** for a recruiter's open role, producing transparent match score rings and **"why this candidate fits"** chips (e.g., *Shared stack: FastAPI + Next.js · IIT Madras '24 · Ex-Razorpay intern*).

### 3. Double Opt-In & Grounded Recruiter Outreach
- **Privacy-first contact:** Never expose candidate emails publicly. When a recruiter clicks **Write email** on a matched candidate:
  1. `draft_grounded_email()` generates a personalized, fact-grounded intro citing only the candidate's verified skills/projects and the recruiter's verified role.
  2. In **Opt-In Relay Mode**, Brevo sends the recruiter's pitch to the candidate's verified email (with `Reply-To` set to the verified recruiter), or creates a thread in `/messages`.
  3. Once the candidate accepts or replies, the thread moves to **Replied** in `/pipeline` and both sides can book an interview slot via `/meetings` (`.ics` export).

### 4. Implementation Checklist to Enable Two-Sided Mapping
1. **DB (`backend/app/db.py`):** Add `role`, `is_discoverable`, and `company_domain` to `ProfileRow`; add `JobBriefRow` for recruiter searches.
2. **Auth (`frontend/` + Clerk):** Add a role selector on `/sign-up` and sync `clerk_user_id` as the canonical `profile_id` in Neon Postgres.
3. **Endpoints (`backend/app/main.py`):**
   - `POST /api/recruiter/matches` — ranks `ProfileRow` where `role == "candidate"` and `is_discoverable == True` against a `JobBriefRow`.
   - `POST /api/recruiter/outreach` — gated by verified corporate recruiter email + candidate opt-in, logging into `OutreachRow`.
4. **UI (`frontend/src/app/`):** Reuse `/people` (switched to **Candidates** view for recruiters), `EmailComposerModal`, `/pipeline`, and `/meetings`.

---

## Local Setup

```bash
# 1. Create Python venv & install backend dependencies
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt

# 2. (Optional) Start local SMTP sink so test emails appear at http://localhost:8025/inbox
python backend/dev-tools/smtp_sink.py

# 3. Start the FastAPI backend (port 8000)
cd backend && uvicorn app.main:app --reload --port 8000

# 4. In a new terminal, install & start the Next.js frontend (port 3000)
cd frontend && npm install && npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **"Try with Sample CV (30s Demo)"**.

---

## Environment Variables & Deployment

| Variable | Where | Required | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Frontend (Vercel) | Yes | Base URL of FastAPI backend (`https://backend-sigma-two-66.vercel.app`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Frontend (Vercel) | Optional | Enables Clerk sign-in/sign-up synced with `WorkspaceProvider` |
| `DATABASE_URL` | Backend (Vercel) | Prod | Neon Postgres connection string (falls back to local SQLite if unset) |
| `CORS_ORIGINS` | Backend (Vercel) | Yes | Comma-separated allowed frontend origins |
| `MAIL_DRIVER` | Backend | Yes | `brevo` (production HTTPS), `resend`, `smtp` (local dev), or `simulated` |
| `BREVO_API_KEY`, `MAIL_FROM` | Backend (Prod) | Prod | Brevo API key & verified sender (`ScoutIndia <you@domain.com>`) |
| `TEST_RECIPIENT_EMAIL` | Backend (Prod) | Optional | Optional fallback allowlisted test address |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USE_TLS` | Backend (Local) | Local | Local SMTP sink (`localhost:1025`) or Mailpit (`docker compose up -d`) |

---

## Data Sources & Limitations
- **Sources:** Live Wikipedia REST API (`39` summaries), GitHub Public API (`15` orgs), official startup `/about` & `/team` pages, and live DNS `MX` lookups via `dnspython` (`99.4%` valid MX), plus 1,000 generated load-test profiles (`is_synthetic = 1`).
- **Limitations:** Outbound port 25 is blocked on most residential/cloud networks, so contact email patterns remain `likely` unless verified from an open port-25 host. See [`docs/METHODOLOGY.md`](./docs/METHODOLOGY.md) for the full technical write-up.
