# Startup Selection Rubric — Indian Startup Database

## Goal
Curate a high-signal, verified dataset of **60–100 product-led startups in India** where a founding full-stack/AI engineer or intern would genuinely want to work, along with their co-founders and engineering/product leaders.

## Selection Criteria
1. **Geography**: Founded in India or maintaining primary engineering/product operations in India (Bengaluru, Mumbai, Delhi NCR, Hyderabad, Pune, Chennai, Kochi).
2. **Product & Engineering Culture**: Software-first, product-led companies building proprietary technology (AI/ML, DevTools, Fintech, SaaS, Climate, HealthTech, Consumer Tech, DeepTech). Pure services/agencies and non-tech businesses are excluded.
3. **Founder Accessibility & Stage Diversity**:
   - **Early / Seed / Series A** (~40%): High-velocity teams where cold outreach to a founder directly converts to interviews.
   - **Series B / Growth** (~35%): Scaling product teams with strong engineering brands.
   - **Category Leaders / Unicorns** (~25%): Iconic Indian tech startups (e.g., Zerodha, Razorpay, Postman, BrowserStack) for benchmark matching and aspirational outreach.
4. **Source Verifiability (Hard Gate)**:
   - Every company and founder record MUST be backed by at least one permitted public source URL (Wikipedia, Wikidata, official company `/about` or `/team` page after checking `robots.txt`, public GitHub organization, or public YC/press directory).
   - **Zero fabrication**: Unknown fields (e.g., education, past companies, email) are stored as `null` / `[]` rather than guessed or hallucinated.
   - **No prohibited scraping**: LinkedIn, Wellfound, Crunchbase, and Apollo are never scraped.

## Schema
### `companies`
- `id` (TEXT PK, slug)
- `name` (TEXT)
- `website` (TEXT)
- `sector` (TEXT: `AI/ML`, `DevTools`, `Fintech`, `SaaS`, `Consumer`, `Climate`, `HealthTech`, `Logistics/Commerce`, `DeepTech`)
- `stage` (TEXT: `Seed`, `Series A`, `Series B`, `Growth`, `Bootstrapped`, `Public/Unicorn`)
- `hq_city` (TEXT)
- `founded_year` (INTEGER, nullable)
- `description` (TEXT)
- `tags` (JSON array)
- `source_urls` (JSON array)
- `retrieved_at` (TEXT, ISO-8601)

### `people`
- `id` (TEXT PK, slug)
- `company_id` (TEXT FK -> `companies.id`)
- `name` (TEXT)
- `role` (TEXT)
- `bio` (TEXT, nullable)
- `education` (JSON array)
- `past_companies` (JSON array)
- `skills` (JSON array)
- `interests` (JSON array)
- `public_profile_url` (TEXT, nullable)
- `source_urls` (JSON array)
- `email_guess` (TEXT, nullable)
- `email_status` (TEXT: `verified`, `likely`, `unverified`)
- `email_confidence` (REAL, 0.0–1.0)
- `retrieved_at` (TEXT, ISO-8601)
