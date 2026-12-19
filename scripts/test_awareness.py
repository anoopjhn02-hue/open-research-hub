"""Offline contract tests for the invitation and facilitator counts."""
from html.parser import HTMLParser
from itertools import product
import json
from pathlib import Path
import re
import subprocess

import pytest

DOCS = Path(__file__).resolve().parents[1] / "docs"
KEYS = ("r1s", "r1r", "r2s", "r2r")


class Page(HTMLParser):
    def __init__(self, name):
        super().__init__()
        self.source = (DOCS / f"{name}.html").read_text(encoding="utf8")
        self.elements = []
        self.feed(self.source)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


@pytest.mark.parametrize("name", ["join", "pilot-planner"])
def test_no_automatic_outreach(name):
    page = Page(name)
    ids = [a["id"] for _, a in page.elements if "id" in a]
    assert len(ids) == len(set(ids))
    assert "default-src 'none'" in page.source and "form-action 'none'" in page.source
    assert not re.search(
        r"fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|"
        r"indexedDB|document\.cookie|clipboard\.read|URLSearchParams|location\.search|"
        r"mailto:|tel:|[\w.+-]+@[\w.-]+\.\w+", page.source, re.I,
    )
    for tag, attrs in page.elements:
        assert tag not in ("form", "iframe", "embed", "object")
        assert "src" not in attrs and "action" not in attrs and "formaction" not in attrs
    if name == "join":
        links = {a.get("href") for tag, a in page.elements if tag == "a"}
        assert {"beta.html", "pilot-planner.html"} <= links
        assert {"copy", "copyLink", "reply", "print", "qr"} <= set(ids)
        assert any(t == "svg" and a.get("id") == "qr" for t, a in page.elements)
        assert "@media print" in page.source


def evaluate(batches):
    source = Page("pilot-planner").source
    script, = re.findall(r"<script>(.*?)</script>", source, re.S)
    runner = """
    const vm = require("node:vm");
    const {script, batches} = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const calc = vm.runInNewContext(script + "\\ncalculate", {}, {timeout: 2000});
    const rows = batches.map(groups => {
      try {
        const {actual, credit, remaining, met} = calc(groups);
        return [actual, credit, remaining, met];
      } catch { return "invalid"; }
    });
    process.stdout.write(JSON.stringify(rows));
    """
    run = subprocess.run(
        ["node", "-e", runner], text=True, capture_output=True, check=True,
        input=json.dumps(dict(script=script, batches=batches)), timeout=20,
    )
    return json.loads(run.stdout)


def test_targets_are_per_group():
    cases = []
    expected = []
    for counts in product((0, 2, 3, 4, 999), repeat=4):
        cases.append({k: {"booked": 7, "attended": n} for k, n in zip(KEYS, counts)})
        credit = sum(min(3, n) for n in counts)
        expected.append([sum(counts), credit, 12 - credit, min(counts) >= 3])
    assert evaluate(cases) == expected


def test_invalid_counts_are_not_coerced():
    good = {k: {"booked": 0, "attended": 1} for k in KEYS}
    bad = [None, [], {}, {**good, "extra": 0}, {**good, "__proto__": {}}]
    for key in KEYS:
        bad.append({k: v for k, v in good.items() if k != key})
        for field in ("booked", "attended"):
            for value in (-1, 0.1, 1000, "1", None, False, [], {}):
                bad.append({**good, key: {**good[key], field: value}})
        bad.append({**good, key: {**good[key], "name": "synthetic"}})
    assert evaluate(bad) == ["invalid"] * len(bad)
