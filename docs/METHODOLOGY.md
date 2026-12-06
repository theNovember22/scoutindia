# Methodology — ScoutIndia (Cold-Emailing Tool for Indian Startups)

## Approach

I understood the problem as building a high-signal, end-to-end founder outreach tool modeled on Mapped (`mpped.com`), adapted from investment banking to **product-led startups in India**. The core job-to-be-done for an early-career engineer or intern is not "blast 1,000 generic templates," but: (1) turn an unstructured CV into structured facts, (2) rank the right founders to contact with transparent reasons *why*, (3) inspect each founder's real background, (4) draft a short, truthful email anchored only in verified shared facts, and (5) track outreach status in one place.

To move from a minimal brief to a working product in ~24 hours without paid APIs, I structured the build into three decoupled layers:
1. A reproducible, source-backed **data pipeline** (`/data-pipeline`) that seeds a read-only SQLite database (`data/startups.db`).
2. A lightweight **FastAPI backend** (`/backend`) handling CV parsing, hybrid BM25 + fuzzy matching, grounded email drafting, a hard server-side test-send safeguard, and outreach tracking.
3. A **Next.js App Router frontend** (`/frontend`) with a 1-click 30-second demo mode, interactive chip editing, a slide-over founder profile drawer, a side-by-side "facts used" email composer, and a Kanban/table outreach tracker.

---

## Data sourcing

I structured the dataset into **two clearly labelled tiers** in `/data-pipeline`:
1. **Tier 1 — Verified Real Indian Startups (`is_synthetic = false`):** **144 Indian startups** and **158 founders/engineering leaders** across 9 sectors (SaaS: 32, Fintech: 27, AI/ML: 21, Consumer: 20, DevTools: 15, HealthTech: 9, DeepTech: 7, Logistics/Commerce: 7, Climate: 6) and major Indian tech hubs (Bengaluru, Mumbai, Delhi NCR, Chennai, Hyderabad, Pune, Kochi).
2. **Tier 2 — Synthetic Demo Dataset (`is_synthetic = true`):** **1,000 demo companies** and **1,000 LinkedIn-style demo profiles** generated reproducibly with `Faker("en_IN")` (`seed=42`) for load-testing vector retrieval, pagination, and UI filtering. Every synthetic record uses reserved domains (`@example.com` / `@demo.invalid`), zero phone numbers, excludes all real founder names, and is kept distinct in the database (`is_synthetic` column). In the workspace UI and `/api/matches`, all 1,158 contacts are ranked together in one unified list without Real/Demo UI toggles, with this disclosure documented in **Account → Data and deletion** and here so synthetic profiles are never represented as real people.

**Selection rubric (`data-pipeline/RUBRIC.md`):**
- **Geography:** Founded in India or maintaining primary product/engineering teams in India.
- **Culture:** Software-first, product-led companies where a founding/full-stack intern can ship high-leverage product or infrastructure work.
- **Stage mix:** Deliberately balanced across Seed/Series A/Bootstrapped (high founder accessibility) and Series B/Growth/Unicorns (strong engineering brands like Zerodha, Razorpay, Postman, BrowserStack, Sarvam AI, Hasura, SigNoz).

**Permitted public sources only:**
- I strictly avoided scraping sites that forbid it (LinkedIn, Wellfound, Crunchbase, Apollo).
- Every record cites at least one permitted public URL: **Wikipedia REST API** (`39` live-fetched summaries), **GitHub Public API** (`15` live-fetched open-source startup organizations), and official company `/about` or `/team` pages.
- **Zero fabrication:** `100.0%` of companies and people have verified source URLs. Where education (`89.9%` populated) or past companies (`73.4%` populated) were not publicly documented in our sources, they were left empty (`[]`) rather than guessed.

---

## Email-finding method

I implemented a zero-cost, 4-stage email-finding and verification pipeline (`data-pipeline/email_verifier.py`) that **never sends an email to test an address**:

1. **Domain extraction & candidate generation:** Extract the canonical domain from the startup's website and generate standard startup founder patterns (`first@domain`, `first.last@domain`, `flast@domain`, `f.last@domain`, `firstlast@domain`), plus RFC-like syntax validation.
2. **Live DNS MX lookup (`dnspython`):** Query `MX` records for every startup domain to confirm the domain accepts mail and fingerprint the provider. Across our **158 founder records**, **99.4%** (`157/158`) resolved valid live MX records: **124 Google Workspace**, **20 Microsoft 365**, **7 Enterprise Gateway**, **2 Zoho Mail**, **4 Custom/Other**, and **1 unresolved**.
3. **Catch-all & SMTP `RCPT TO` probe (polite small sample):** On a small 5-domain sample, the verifier attempts a port-25 `HELO` / `MAIL FROM` / `RCPT TO` handshake against the primary MX host for both the target pattern and a random nonexistent address (`zxq_nonexistent_probe_99182@domain`) to detect catch-all servers.
4. **Confidence labeling:** Each founder receives `email_status` (`verified`, `likely`, `unverified`) and `email_confidence` (`0.0–1.0`). Because residential ISPs and free cloud tiers block outbound port 25, most MX-valid Google Workspace / M365 guesses are honestly labeled `likely` (`0.68` confidence) rather than overclaimed as `verified`.

**Cost per 1,000 founders comparison:**

| Method | Cost / 1,000 Founders | How It Works | Honest Accuracy & Limits |
| :--- | :--- | :--- | :--- |
| **Our Free Pipeline** | **\$0.00** | Pattern generation + live `dnspython` MX + optional SMTP `RCPT TO` | ~65–75% pattern hit rate at Seed/Series A (`first@domain`); cannot confirm exact mailbox when port 25 is blocked or domain is catch-all. |
| **ZeroBounce** (Verification only) | **~\$8 – \$10** | Paid SMTP/catch-all verification API (published pay-as-you-go ~$16–\$20 for 2,000 credits) | High deliverability check (~98% claimed on non-catch-all), but still requires you to find/generate the candidate email first. |
| **Hunter.io** (Discovery + Verify) | **~\$49 – \$98** | Domain search + pattern + verification (Starter plan \$49/mo for 500 searches / 1,000 verifications) | Strong for established domains; lower coverage on brand-new Seed startups in India. |
| **Apollo.io** (Enrichment) | **~\$49 – \$59/mo** | Pre-built B2B contact database + credit-gated exports (Basic tier) | Fast, but violates our no-paid-API / no-scraping constraint and can have stale job-change data. |

---

## Matching and personalisation

**Vector Retrieval + Rule-Based Re-ranking (`backend/app/matcher.py`):**
- **Offline embeddings:** All 1,158 profiles (158 real + 1,000 synthetic) are embedded offline using `fastembed` (`BAAI/bge-small-en-v1.5`, 384-dim ONNX) and stored in `data/embeddings.npy` (~1.7 MB) + `data/embeddings_ids.json`.
- **Runtime retrieval:** The user's profile is embedded on-the-fly and scored via cosine similarity against `embeddings.npy` (with automatic fallback to `rank_bm25` if `fastembed` is unavailable in a size-constrained serverless environment, logged via `retrieval_path`).
- **Rule-based re-ranking & `rapidfuzz`:** Candidates are re-ranked using `same_college` (+24 UG / +20 PG), `same_college_group` (IIT/NIT/IIIT/BITS/IIM, +10), `same_branch` (+8), `same_degree_level` (+4), `overlapping_years` (±2 years, +4), `past_companies` (+20), `skills` (+9), and `interests/sector` (+8). Real-tier matches are ranked before synthetic demo matches, and if no strong overlap exists, the top 50 weak-similarity matches are returned (`match_tier="weak"`) so the user never sees a false empty state.

**Grounded Personalisation (`backend/app/drafter.py`):**
- Emails are generated using **grounded templates with slot-filling** strictly from `shared_facts_used` and the user's verified profile.
- Every sentence traces back to a real database or CV fact—zero hallucinated claims.
- Users can toggle **Tone** (`Warm`, `Concise`, `Technical`) and **Length** (`Short`, `Medium`), edit inline, inspect the **"Facts Used"** sidebar, and send a **Test-Mode** email only to their own address (hard-enforced server-side via `validate_test_recipient`, returning HTTP `403` for any other recipient).

---

## Tools and AI used

- **AI Coding Assistant:** Used agentic coding assistance to scaffold the monorepo, write boilerplate Pydantic/TypeScript types, and iterate on the UI components while manually reviewing every line, schema, and test.
- **Open-Source Libraries (Zero API Keys):**
  - `pdfplumber` + `python-docx` + curated regex/skills taxonomy for CV parsing (chosen over `spaCy` to stay well under Render's 512 MB RAM free limit).
  - `rank-bm25` + `rapidfuzz` for fast, sub-10ms matching.
  - `dnspython` for live MX record verification.
  - `FastAPI`, `SQLAlchemy`, `Next.js 15`, `Tailwind CSS v4`, `Framer Motion`, `Lucide Icons`.

---

## Tech stack and architecture

- **Frontend:** Next.js 15 (App Router, TypeScript) + Tailwind CSS + Framer Motion, deployed on **Vercel** (free Hobby tier). Includes a mount-time `/api/health` warm-up ping so Render's sleeping free instance wakes smoothly.
- **Backend:** FastAPI (Python) + Pydantic v2 + `slowapi` rate limiting, deployed on **Render** (free Web Service via `render.yaml`).
- **Storage Split:**
  - `data/startups.db` (SQLite, ships in git, opened `?mode=ro`): read-only seed dataset of 144 Indian startups and 158 founders.
  - User state (`profiles`, `outreach`): **Neon Postgres** (free tier via `DATABASE_URL`) in production, with automatic local **SQLite** fallback (`user_state.db`) so Render's ephemeral disk never loses user outreach state.

---

## Costs

- **Development & Build:** \$0.00 (100% open-source stack, public Wikipedia/GitHub APIs, DNS MX queries).
- **Current Run Cost:** \$0.00/month (Vercel Hobby + Render Free Web Service + Neon Free Postgres 0.5 GB + in-repo SQLite).
- **Projected Cost at Scale (e.g., 10,000 active monthly users, 50,000 drafts/month):**
  - Compute (Backend API + async workers): ~\$25–\$50/month (2x small containers).
  - Managed Postgres (Neon Launch / RDS micro): ~\$19–\$25/month.
  - Optional Email Verification (ZeroBounce/SMTP relay pool for 10k new founders/mo): ~\$40–\$80/month.
  - Optional LLM personalization (small open-weight model like Llama-3-8B / Gemma via Groq/vLLM): ~\$10–\$30/month.
  - **Total at 10k MAU:** ~\$95–\$185/month (<\$0.02 per active user/month).

---

## Limitations and trade-offs

1. **Email verification accuracy:** Because port 25 is blocked on most residential/cloud networks, live SMTP `RCPT TO` cannot confirm individual mailboxes in production; most founder emails are labeled `likely` based on live MX records + common startup patterns.
2. **CV parsing depth:** Regex + curated taxonomy (`cv_parser.py`) is fast (<20ms) and fits in <100 MB RAM, but can miss niche universities or non-standard resume layouts—mitigated by the editable **Review Extracted Facts** chip screen.
3. **Render free-tier cold starts:** Render sleeps after 15 minutes of inactivity (~30–50s wake-up), mitigated by an automatic frontend warm-up ping and status indicator.
4. **Static seed snapshot:** The 144-startup database is a point-in-time snapshot rather than a live-crawled index; re-running `data-pipeline/fetch_raw.py` and `build_db.py` refreshes it.

---

## Beyond the product

If I were the **founder or product owner** taking this beyond Mapped:
1. **Warm-intro graph:** Ingest a user's exported LinkedIn connections CSV (user-consented, zero scraping) or GitHub stargazer/contributor overlap to surface *"2nd-degree warm intro paths"* alongside cold emails.
2. **Automated follow-up & reply classification:** Schedule polite 4-day and 9-day follow-up bumps, and classify incoming replies (`Interested`, `Not hiring right now`, `Forwarding to CTO`) to auto-update the Kanban pipeline.
3. **Deliverability & domain warm-up:** Guide candidates to send via their own Gmail/Outlook OAuth (with per-day rate caps of 15–20 personalized emails, SPF/DKIM checks, and one-click opt-out/unsubscribe compliance) so they never land in spam.
4. **Reply-rate feedback loop:** Track which hook types (shared alma mater vs. open-source PR vs. past company) convert best by startup stage, feeding anonymized conversion weights back into the ranking model.
5. **Scaling the architecture:** Move CV parsing and MX/SMTP verification to async background queues (Celery/Redis or Vercel Queues), add hybrid **pgvector** semantic search over startup engineering blogs/GitHub READMEs, and run scheduled weekly enrichment workers that diff company `/careers` and `/about` pages.
