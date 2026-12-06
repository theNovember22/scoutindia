# Proofr Cold-Emailing Tool — TODO

## Phase 0: Repo Scaffold
- [x] Initialize git repository and `.gitignore`
- [x] Create monorepo structure (`/frontend`, `/backend`, `/data-pipeline`, `/docs`)
- [x] Add `.env.example` files and `README.md` skeleton
- [x] Commit Phase 0 scaffold

## Phase 1: Data Pipeline & Seed Database
- [x] Define selection criteria rubric for Indian startups (`data-pipeline/RUBRIC.md`)
- [x] Build permitted-source data collection & cleaning scripts (`data-pipeline/`)
- [x] Build founder email pattern generator + DNS/MX/catch-all/SMTP verification module
- [x] Seed SQLite database (`data/startups.db`) with ~70-90 verified Indian startups & founders (144 companies, 158 people)
- [x] Generate data quality report & cost-per-1,000 comparison
- [x] Commit Phase 1

## Phase 2: FastAPI Backend
- [ ] Set up FastAPI app, Pydantic schemas, SQLite (read-only seed) + Postgres/SQLite user DB
- [ ] Implement CV parsing (`pdfplumber`/`python-docx` + regex + curated skills taxonomy)
- [ ] Implement matching engine (TF-IDF/BM25 + `rapidfuzz` + rule-based overlap + human-readable reasons)
- [ ] Implement grounded email drafting engine (templates + slot-filling from verified shared facts)
- [ ] Implement test-only email send guard (`POST /api/emails/send`) + SMTP / Ethereal / local mail catcher
- [ ] Implement outreach tracker CRUD (`GET/POST/PATCH /api/outreach`)
- [ ] Add rate limiting, upload size limits, CORS, `/api/health`
- [ ] Write `pytest` suite (parsing, matching, send guard, outreach)
- [ ] Commit Phase 2

## Phase 3: Next.js Frontend
- [ ] Scaffold Next.js App Router + TypeScript + Tailwind CSS + Framer Motion + Lucide icons
- [ ] Build typed API client + Render warm-up ping & loading state
- [ ] Build Landing page + 1-click "Try with Sample CV" demo mode
- [ ] Build Onboarding stepper (CV upload / manual form + extracted-facts chip editor)
- [ ] Build Matches page (score ring, "why relevant" bullets, filters, search, shortlist)
- [ ] Build Person Profile drawer/page (experience timeline, shared-facts highlighting, sources)
- [ ] Build Email Composer (side-by-side draft + "facts used", tone/length toggles, Test Mode safeguard, send test to me)
- [ ] Build Outreach Tracker (Kanban + Table view, status pipeline, notes, stats header)
- [ ] Commit Phase 3

## Phase 4: UI Polish Pass
- [ ] Dark/light theme toggle, refined typography, glassmorphism/gradients
- [ ] Skeleton loaders, empty states, error states, toast notifications
- [ ] Responsive mobile layout & keyboard/a11y audit
- [ ] Commit Phase 4

## Phase 5: Deployment Config
- [ ] Add `render.yaml` and `vercel.json`
- [ ] Verify production build & CORS config
- [ ] Deploy or prepare exact deployment steps & env vars
- [ ] Commit Phase 5

## Phase 6: End-to-End Verification
- [ ] Run full E2E flow with bundled sample CV (upload -> match -> profile -> draft -> test send -> outreach)
- [ ] Fix any bugs discovered
- [ ] Commit Phase 6

## Phase 7: Documentation
- [ ] Complete `/docs/METHODOLOGY.md` with exact required headings
- [ ] Complete `/docs/SUBMISSION_NOTE.md`
- [ ] Complete `README.md` with Mermaid architecture diagram, setup (<5 commands), env table, data sources, limitations
- [ ] Commit Phase 7
