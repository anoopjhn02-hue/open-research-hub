"""Public synthetic examples only. Exercise the CLI through its stdin boundary."""

import json
from pathlib import Path
import re
import subprocess
import sys

import pytest
import yaml


ROOT = Path(__file__).resolve().parents[1]
CHOICES = {
    "task": {"compare", "evidence", "discovery", "invocation"},
    "outcome": {"independent", "assisted", "blocked", "skipped"},
    "barrier": {"none", "navigation", "wording", "setup", "accessibility", "other"},
}


def collect(lines):
    return subprocess.run(
        [sys.executable, str(ROOT / "scripts/feedback.py")],
        input=lines, capture_output=True, text=True, timeout=10,
    )


def test_feedback_counts():
    blank = json.loads(collect("").stdout)
    assert blank["reports"] == 0
    assert set(blank["tasks"]) == CHOICES["task"]
    for row in blank["tasks"].values():
        assert row["attempts"] == 0
        for field in ("outcome", "barrier"):
            assert row[field + "s"] == dict.fromkeys(CHOICES[field], 0)

    sample = collect(
        "ORH61|compare|blocked|navigation\n"
        "ORH61|compare|skipped|none\n"
        "ORH61|discovery|independent|none\n"
        "ORH61|invocation|assisted|setup\n"
    )
    assert sample.returncode == 0
    result = json.loads(sample.stdout)
    assert result["reports"] == 4
    rows = result["tasks"]
    assert rows["compare"]["attempts"] == 1
    assert rows["compare"]["outcomes"]["skipped"] == 1
    assert rows["compare"]["barriers"]["navigation"] == 1
    assert rows["discovery"]["outcomes"]["independent"] == 1
    assert rows["invocation"]["outcomes"]["assisted"] == 1
    assert rows["evidence"] == blank["tasks"]["evidence"]


@pytest.mark.parametrize("bad", [
    "ORH62|compare|blocked|setup", "ORH61|unknown|blocked|none",
    "ORH61|compare|unknown|none", "ORH61|compare|blocked|unknown",
    "ORH61|compare|blocked", "ORH61|compare|blocked|none|synthetic-marker",
])
def test_no_echo_or_partial_counts(bad):
    result = collect("ORH61|compare|blocked|setup\n" + bad + "\n")
    assert result.returncode != 0 and not result.stdout
    assert bad not in result.stderr and "synthetic-marker" not in result.stderr


def test_choice_contract_and_public_handoff():
    read = lambda name: (ROOT / name).read_text(encoding="utf8")
    page = read("docs/feedback.html")
    assert "default-src 'none'" in page and "form-action 'none'" in page
    assert not re.search(
        r"fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|"
        r"indexedDB|document\.cookie|<script[^>]*\bsrc\s*=", page, re.I,
    )
    for field, values in CHOICES.items():
        options = re.search(fr'<select[^>]*id="{field}"[^>]*>(.*?)</select>', page, re.S)
        assert options
        assert set(re.findall(r'<option[^>]*value="([^"]+)"', options[1])) == values
    for name in ("index", "install", "demo"):
        assert 'href="feedback.html"' in read(f"docs/{name}.html")
    form = yaml.safe_load(read(".github/ISSUE_TEMPLATE/beta.yml"))
    assert form["name"] and form["description"]
    assert any(field["type"] in {"input", "textarea"} and field["validations"]["required"]
               for field in form["body"])
    assert any(option.get("required") for field in form["body"]
               if field["type"] == "checkboxes" for option in field["attributes"]["options"])
