"""Run the browser counter against the Python reference without touching user data."""

import io
import itertools
import json
from pathlib import Path
import re
import runpy
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
CLI = runpy.run_path(str(ROOT / "scripts/feedback.py"))
TASKS = ("compare", "evidence", "discovery", "invocation")
LINE = "ORH61|compare|independent|none"


def browser_counts(batches):
    source = (ROOT / "docs/beta-dashboard.html").read_text(encoding="utf8")
    script, = re.findall(r"<script>(.*?)</script>", source, re.S)
    runner = """
    const vm = require("node:vm");
    const {script, batches} = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const summarize = vm.runInNewContext(script + "\\nsummarize", {}, {timeout: 2000});
    process.stdout.write(JSON.stringify(batches.map(batch => {
      try { return summarize(batch); }
      catch { return "invalid"; }
    })));
    """
    result = subprocess.run(
        ["node", "-e", runner], input=json.dumps(dict(script=script, batches=batches)),
        text=True, capture_output=True, timeout=20, check=True,
    )
    return json.loads(result.stdout)


def test_counter_parity():
    lines = ["|".join(("ORH61", *values)) for values in itertools.product(
        TASKS, ("independent", "assisted", "blocked", "skipped"),
        ("none", "navigation", "wording", "setup", "accessibility", "other"),
    )]
    assert len(lines) == 96
    batches = ["", *lines, "\r\n".join(lines), "\n".join(lines) + "\n",
               (LINE + "\r\n") * 10000]
    counts = browser_counts(batches)
    assert counts == [CLI["summarize"](io.BytesIO(s.encode("ascii"))) for s in batches]
    assert counts[-1]["reports"] == 10000
    assert counts[-2]["tasks"]["compare"]["attempts"] == 18


def test_reject_whole_batch():
    bad = [
        "\n", " " + LINE, LINE + "\r", "\ufeff" + LINE, LINE + "\x00", LINE + "\n\n",
        (LINE + "\n") * 10001, "a" * 129, LINE + "|extra", LINE + "\n#",
        LINE.replace("ORH61", "ORH62"), LINE.replace("compare", "__proto__"),
        LINE.replace("none", "constructor"), LINE.replace("independent", "toString"),
        LINE.replace("none", "noné"), LINE + "\n" + LINE + "\t",
    ]
    for batch in bad:
        with pytest.raises(ValueError):
            CLI["summarize"](io.BytesIO(batch.encode("utf8")))
    assert browser_counts(bad) == ["invalid"] * len(bad)


@pytest.mark.parametrize("name", ["beta", "beta-dashboard"])
def test_static_privacy(name):
    source = (ROOT / f"docs/{name}.html").read_text(encoding="utf8")
    assert "default-src 'none'" in source and "form-action 'none'" in source
    assert not re.search(
        r"fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|"
        r"indexedDB|document\.cookie|clipboard\.read|<script[^>]*\bsrc\s*=|<iframe",
        source, re.I,
    )
    if name == "beta":
        for task in TASKS:
            assert f'href="feedback.html#{task}"' in source
