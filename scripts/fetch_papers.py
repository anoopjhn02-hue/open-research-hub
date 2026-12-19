import argparse
import json
import os
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from xml.etree.ElementTree import ParseError

import httpx
import yaml
from normalize import normalize, rank
from sources import arxiv_client, europe_pmc, openalex

ROOT = Path(__file__).resolve().parents[1]
CONFIG = yaml.safe_load((ROOT / "scripts/config.yaml").read_text())
SOURCES = {"openalex": openalex, "arxiv": arxiv_client, "europe_pmc": europe_pmc}


def requester(client):
    next_arxiv = 0

    def get(url, params):
        nonlocal next_arxiv
        for attempt in range(3):
            if "arxiv.org" in url:
                time.sleep(max(0, next_arxiv - time.monotonic()))
                next_arxiv = time.monotonic() + 3.1
            response = client.get(url, params=params)
            if response.status_code not in (429, 502, 503, 504) or attempt == 2:
                break
            delay = int(response.headers.get("retry-after", 2 ** (attempt + 1)))
            if delay > 60:
                break
            time.sleep(delay)
        return response.raise_for_status()

    return get


def main():
    parser = argparse.ArgumentParser()
    cap = CONFIG["max_papers_per_domain"]
    parser.add_argument("--limit", type=int, default=cap)
    limit = parser.parse_args().limit
    if not 1 <= limit <= cap:
        parser.error(f"limit must be 1 to {cap}")
    end = datetime.now(UTC).date()
    start = end - timedelta(days=CONFIG["lookback_days"] - 1)
    email = os.getenv("CONTACT_EMAIL") or CONFIG["contact_email"]
    missing = []
    with httpx.Client(
        timeout=30, headers={"User-Agent": f"OpenResearchHub/0.1 (mailto:{email})"}
    ) as client:
        get = requester(client)
        for domain, rules in CONFIG["domains"].items():
            path = ROOT / "docs/topics" / domain / "latest.json"
            rows = []
            for name, query in rules.items():
                try:
                    batch = [
                        normalize(r, domain)
                        for r in SOURCES[name].fetch(get, query, start, end)
                    ]
                    valid = [
                        r
                        for r in batch
                        if r and str(start) <= r["published_date"] <= str(end)
                    ]
                    print(domain, name, len(valid), flush=True)
                    rows.extend(valid)
                except (
                    httpx.HTTPError,
                    ValueError,
                    KeyError,
                    TypeError,
                    ParseError,
                ) as err:
                    print(
                        domain,
                        name,
                        type(err).__name__,
                        getattr(getattr(err, "response", None), "status_code", ""),
                        flush=True,
                    )
            if not rows:
                missing.append(domain)
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            path.with_suffix(".tmp").write_text(
                json.dumps(rank(rows, limit), ensure_ascii=False, indent=2) + "\n",
                encoding="utf8",
            )
            path.with_suffix(".tmp").replace(path)
    if missing:
        raise SystemExit(
            "No fresh results, retained prior files for " + ", ".join(missing)
        )


if __name__ == "__main__":
    main()
