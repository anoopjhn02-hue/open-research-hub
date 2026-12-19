"""Safety and distribution contracts for the standalone setup page."""

import json
from pathlib import Path
import re
from html.parser import HTMLParser


ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "docs/install.html").read_text(encoding="utf8")


class SetupParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.controls = {}
        self.options = set()

    def handle_starttag(self, tag, attrs):
        props = dict(attrs)
        assert tag not in {"iframe", "object", "embed", "form", "base"}
        assert "src" not in props
        if "id" in props:
            assert props["id"] not in self.controls
            self.controls[props["id"]] = tag
        if tag == "option":
            self.options.add(props.get("value"))


def test_explicit_installation():
    parser = SetupParser()
    parser.feed(HTML)
    assert {"shared", "vscode", "codex", "codex-cli", "claude-cli"} <= parser.options
    for key in ("cursor", "vscode"):
        assert parser.controls[key] == "a"
    for key in ("copy", "copyDoctor"):
        assert parser.controls[key] == "button"
    assert "doctor" in parser.controls
    assert "cursor://anysphere.cursor-deeplink/mcp/install?" in HTML
    assert "vscode:mcp/install?" in HTML
    assert "--doctor" in HTML and "search_library" in HTML
    assert "default-src 'none'" in HTML and "form-action 'none'" in HTML
    scripts = "\n".join(re.findall(r"<script\b[^>]*>(.*?)</script>", HTML, re.I | re.S))
    assert scripts
    assert not re.search(
        r"\b(fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|"
        r"localStorage|sessionStorage|indexedDB|URLSearchParams\s*\(\s*location|"
        r"location\.(?:search|hash|href)|document\.(?:cookie|URL)|eval\s*\()",
        scripts, re.I,
    )


def test_only_reviewed_archive():
    config = json.loads((ROOT / "clients/mcp.json").read_text(encoding="utf8"))
    pin = config["mcpServers"]["open-research-hub"]["args"][1]
    assert set(re.findall(r'https://[^\s"<>]+\.tar\.gz', HTML)) == {pin}
