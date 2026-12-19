"""Build a self-contained snapshot with no local web server."""

import json

from fetch_papers import ROOT

docs = ROOT / "docs"
papers = {
    p.parent.name: json.loads(p.read_text(encoding="utf8"))
    for p in (docs / "topics").glob("*/latest.json")
}
template = (docs / "index.html").read_text(encoding="utf8")
data = json.dumps(papers, ensure_ascii=True, separators=(",", ":")).replace(
    "<", r"\u003c"
)
assert "<!-- snapshot -->" in template and len(papers) == 6
(ROOT / "Open Research Hub.html").write_text(
    template.replace(
        "<!-- snapshot -->",
        f'<script id="snapshot" type="application/json">{data}</script>',
    ),
    encoding="utf8",
)
