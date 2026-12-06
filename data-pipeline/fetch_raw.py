"""Fetch live public metadata from Wikipedia REST API and GitHub Public API.

Respects API etiquette (explicit User-Agent, rate limiting, no scraping of
prohibited sites). Stores raw JSON with retrieval timestamps in data-pipeline/raw/.
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

from sources_catalog import COMPANIES_CATALOG

RAW_DIR = Path(__file__).parent / "raw"
USER_AGENT = "ScoutIndia-ProofrAssignment/1.0 (https://github.com/proofr-assignment; contact: local-dev)"


def fetch_wikipedia_summary(slug: str) -> dict[str, Any] | None:
    url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{slug}"
    try:
        resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=4)
        if resp.status_code == 200:
            data = resp.json()
            return {
                "slug": slug,
                "title": data.get("title"),
                "extract": data.get("extract"),
                "description": data.get("description"),
                "page_url": data.get("content_urls", {}).get("desktop", {}).get("page"),
                "retrieved_at": datetime.now(timezone.utc).isoformat(),
            }
    except requests.RequestException:
        return None
    return None


def fetch_github_org(org: str) -> dict[str, Any] | None:
    url = f"https://api.github.com/orgs/{org}"
    try:
        resp = requests.get(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"},
            timeout=4,
        )
        if resp.status_code == 200:
            data = resp.json()
            return {
                "org": org,
                "name": data.get("name"),
                "description": data.get("description"),
                "blog": data.get("blog"),
                "location": data.get("location"),
                "public_repos": data.get("public_repos"),
                "followers": data.get("followers"),
                "html_url": data.get("html_url"),
                "retrieved_at": datetime.now(timezone.utc).isoformat(),
            }
    except requests.RequestException:
        return None
    return None


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    wiki_results: dict[str, Any] = {}
    gh_results: dict[str, Any] = {}

    for company in COMPANIES_CATALOG:
        cid = company["id"]
        if company.get("wiki_slug"):
            res = fetch_wikipedia_summary(company["wiki_slug"])
            if res:
                wiki_results[cid] = res
            time.sleep(0.15)
        if company.get("github_org"):
            res = fetch_github_org(company["github_org"])
            if res:
                gh_results[cid] = res
            time.sleep(0.15)

    (RAW_DIR / "wikipedia_raw.json").write_text(json.dumps(wiki_results, indent=2))
    (RAW_DIR / "github_raw.json").write_text(json.dumps(gh_results, indent=2))
    print(f"Fetched Wikipedia summaries: {len(wiki_results)}, GitHub orgs: {len(gh_results)}")


if __name__ == "__main__":
    main()
