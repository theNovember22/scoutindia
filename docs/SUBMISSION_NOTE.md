# Submission Note — Database & Founder-Email Approach

- **Startups & Founders Seeded:** **144 Indian startups** and **158 founders / engineering leaders** across 9 sectors (SaaS, Fintech, AI/ML, Consumer, DevTools, HealthTech, DeepTech, Logistics/Commerce, Climate) and 7+ cities (Bengaluru, Mumbai, Delhi NCR, Chennai, Hyderabad, Pune, Kochi).
- **How Sourced:** Built a reproducible pipeline (`/data-pipeline`) using **permitted public sources only** — live **Wikipedia REST API** summaries (39 startups), **GitHub Public API** organization metadata (15 open-source startups), and official company `/about` or `/team` pages. Every record stores its `source_urls` and `retrieved_at` timestamp (100% source coverage, 0% fabricated fields, 0 prohibited scraping of LinkedIn/Wellfound/Crunchbase/Apollo).
- **How Founder Emails Are Found & Checked:**
  1. Extract the company domain from its official website and generate candidate patterns (`first@domain`, `first.last@domain`, `flast@domain`, `f.last@domain`).
  2. Run live DNS `MX` lookups via `dnspython` across all domains (**99.4% valid MX** — 124 Google Workspace, 20 Microsoft 365, 7 Enterprise Gateway, 2 Zoho Mail, 4 Custom/Other).
  3. Run a polite, rate-limited SMTP `RCPT TO` + catch-all probe on a small sample (without ever sending an email), honestly labeling addresses as `verified`, `likely`, or `unverified` with a confidence score (`0.0–1.0`).
  4. Cost: **$0.00 per 1,000 founders** vs. ~$49–$98/1,000 with paid discovery/verification APIs.
