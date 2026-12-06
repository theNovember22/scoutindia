# ScoutIndia — Personalized Cold-Emailing Tool for Indian Startups

> Built for the **Proofr Founding Full-Stack Tech. Intern** assignment. Modeled on [mpped.com](https://mpped.com) ("Mapped"), reimagined for **product-led startups in India** with zero paid APIs and a strict **Test Mode** send safeguard.

## What It Does
1. **Add Background:** Upload a PDF/DOCX/TXT resume, fill a manual form, or click **"Try with Sample CV (30s Demo)"**. Extracts education, past companies, skills, and interests, with an interactive chip editor to refine facts.
2. **Find the Right People:** Ranks **158 founders** across **144 verified Indian startups** using hybrid BM25 + `rapidfuzz` + rule-based overlap scoring, explaining *why* each founder matches.
3. **Profile View:** Slide-over drawer with experience/education timeline, highlighted shared facts, verified email pattern + DNS MX provider, and clickable public source URLs.
4. **Review & Send (Test Mode Only):** Side-by-side email composer showing the draft and the exact **"Facts Used"** panel (zero hallucinated claims), tone/length toggles, and a server-enforced **Test Mode** safeguard that blocks sending to any address except your own.
5. **Track Outreach:** Kanban board + Table view (`Drafted` → `Sent` → `Opened/Replied` → `Follow-up` → `Closed`) with editable notes and response-rate stats.

## Architecture

```mermaid
flowchart LR
  User["Browser (Next.js 15 + Tailwind + Framer Motion)"] -->|REST / JSON| API["FastAPI Backend (Render)"]
  API -->|Read-Only SQLite| SeedDB[("data/startups.db\n144 Startups · 158 Founders")]
  API -->|SQLAlchemy| UserDB[("Neon Postgres / Local SQLite\nProfiles & Outreach")]
  Pipeline["/data-pipeline\nWikipedia + GitHub + dnspython MX"] -->|Seeds| SeedDB
```

## Local Setup (Under 5 Commands)

```bash
# 1. Clone & create Python venv
python3 -m venv .venv && source .venv/bin/activate && pip install -r backend/requirements.txt

# 2. Start the FastAPI backend (port 8000)
cd backend && uvicorn app.main:app --reload --port 8000

# 3. In a new terminal, install & start the Next.js frontend (port 3000)
cd frontend && npm install && npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **"Try with Sample CV (30s Demo)"**.

## Environment Variables

| Variable | Where | Required | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Frontend (Vercel) | Yes | Base URL of FastAPI backend (default `http://localhost:8000`) |
| `DATABASE_URL` | Backend (Render) | Prod | Neon Postgres connection string (falls back to local SQLite if unset) |
| `CORS_ORIGINS` | Backend (Render) | Yes | Comma-separated allowed frontend origins (e.g. `https://your-app.vercel.app`) |
| `TEST_RECIPIENT_EMAIL` | Backend (Render) | Optional | Fallback allowed test-send email address |
| `MAIL_DRIVER` | Backend | Yes | `smtp` (local dev / Mailpit), `resend` (production HTTPS), or `simulated` |
| `RESEND_API_KEY`, `MAIL_FROM` | Backend (Prod) | Prod | Resend HTTPS API key & sender (Render Free tier blocks outbound SMTP ports 25/465/587, so HTTPS is used in prod) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USE_TLS` | Backend (Local) | Local | Local SMTP sink (`python backend/dev-tools/smtp_sink.py`, UI `:8025`) or Mailpit (`docker compose up -d`) |

### Mail Delivery Setup (5-Line Summary)
- **Local:** Run `python backend/dev-tools/smtp_sink.py` (or `docker compose up -d` for Mailpit) and set `MAIL_DRIVER=smtp`, `SMTP_HOST=localhost`, `SMTP_PORT=1025`, `SMTP_USE_TLS=false` in `backend/.env` — view sent emails at `http://localhost:8025/inbox`.
- **Production:** Outbound SMTP ports (25/465/587) are blocked on Render Free, so production uses Resend over HTTPS: set `MAIL_DRIVER=resend`, `RESEND_API_KEY=<key>`, and `MAIL_FROM=ScoutIndia <onboarding@resend.dev>` in your host's secrets.

## Deployment (Free Tiers)
- **Backend (Render):** Connect repo → New Blueprint (`render.yaml`) or Web Service with Root Directory `backend`, Build `pip install -r requirements.txt`, Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set `DATABASE_URL` (Neon Postgres) and `CORS_ORIGINS`.
- **Frontend (Vercel):** Import repo → Root Directory `frontend` → Set `NEXT_PUBLIC_API_URL` to your Render URL → Deploy.

## Data Sources & Limitations
- **Sources:** Live Wikipedia REST API (`39` summaries), GitHub Public API (`15` orgs), official startup `/about` & `/team` pages, and live DNS `MX` lookups via `dnspython` (`99.4%` valid MX). Zero scraping of LinkedIn, Wellfound, Crunchbase, or Apollo.
- **Limitations:** Outbound port 25 is blocked on most residential/cloud networks, so email verification relies on live MX + pattern generation (`likely`) unless run from an open port-25 host. See [`docs/METHODOLOGY.md`](./docs/METHODOLOGY.md) for the full write-up.
