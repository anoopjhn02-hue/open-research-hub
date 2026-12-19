"""Offline checks for generated files and workflow syntax."""

import json
import re

import yaml
from fetch_papers import CONFIG, ROOT
from public_index import allow_abstract

docs = ROOT / "docs"
rows = []
for path in (ROOT / ".github/workflows").glob("*.yml"):
    assert yaml.safe_load(path.read_text())["jobs"]
assert (
    json.loads((ROOT / "mcp-server/src/domains.json").read_text()) == CONFIG["domains"]
)
for slug in CONFIG["domains"]:
    folder = docs / "topics" / slug
    papers = json.loads((folder / "latest.json").read_text(encoding="utf8"))
    assert 0 < len(papers) <= CONFIG["max_papers_per_domain"]
    assert len({r["id"] for r in papers}) == len(papers)
    assert all(
        r["domain"] == slug
        and len(r["abstract"]) <= 1200
        and (not r["abstract"] or allow_abstract(r))
        and (r["abstract"] or r["open_access_url"])
        for r in papers
    )
    assert (folder / "latest.md").stat().st_size
    rows.extend(papers)
for path in docs.rglob("llms.txt"):
    data = path.read_text(encoding="utf8")
    assert data.startswith("# ") and "\n> " in data and "\n## " in data
    for link in re.findall(r"\]\((.*?)\)", data):
        if link.startswith("https://"):
            link = link.split("/topics/")[-1] if "/topics/" in link else "llms-full.txt"
            target = (docs / "topics" / link) if "/" in link else docs / link
        else:
            target = path.parent / link
        assert target.is_file(), target
for filename in ("llms.txt", "llms-full.txt"):
    assert (ROOT / filename).read_bytes() == (docs / filename).read_bytes()
print(
    len(rows),
    "entries,",
    len({r["id"] for r in rows}),
    "unique IDs,",
    sum(bool(r["abstract"]) for r in rows),
    "abstracts,",
    sum(bool(r["open_access_url"]) for r in rows),
    "OA links",
)
