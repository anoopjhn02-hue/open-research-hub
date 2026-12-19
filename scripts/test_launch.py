"""Public launch checks. No network calls, publishing or application registration."""

import json
from pathlib import Path
import re
from xml.etree import ElementTree

import yaml


ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def test_distribution_metadata_agrees():
    package = json.loads(read("package.json"))
    nested = json.loads(read("mcp-server/package.json"))
    registry = json.loads(read("server.json"))
    assert nested["private"] is True
    assert package["version"] == nested["version"] == registry["version"]
    assert registry["name"] == package["mcpName"]
    assert registry["name"].startswith("io.github.anoopjhn02-hue/")
    assert registry["repository"]["url"].rstrip("/") == (
        "https://github.com/anoopjhn02-hue/open-research-hub"
    )
    entry, = registry["packages"]
    assert entry["registryType"] == "npm"
    assert entry["identifier"] == package["name"]
    assert entry["version"] == package["version"]
    assert entry["transport"]["type"] == "stdio"
    assert package["version"] in read("CHANGELOG.md")


def test_workflow_issue_form():
    raw = read(".github/ISSUE_TEMPLATE/workflow.yml")
    form = yaml.safe_load(raw)
    assert form["name"] and form["description"]
    assert re.search(r"private|sensitive", raw, re.I)
    assert re.search(r"tokens?|credentials?|keys?", raw, re.I)
    fields = [item for item in form["body"] if item["type"] != "markdown"]
    assert len({field["id"] for field in fields}) == len(fields)
    assert sum(field.get("validations", {}).get("required") is True for field in fields) >= 3
    for field in fields:
        assert re.fullmatch(r"[a-zA-Z0-9_-]+", field["id"])
        assert field["attributes"]["label"]
        if field["type"] in ("dropdown", "checkboxes"):
            assert field["attributes"]["options"]


def test_local_banner():
    asset = "assets/research-hub.svg"
    assert asset in read("README.md")
    content = read(asset)
    root = ElementTree.fromstring(content)
    ns = "{http://www.w3.org/2000/svg}"
    assert root.tag == ns + "svg"
    assert root.attrib["viewBox"]
    assert root.findtext(ns + "title") and root.findtext(ns + "desc")
    assert not re.search(r"@import|url\(\s*['\"]?https?:", content, re.I)
    for item in root.iter():
        assert item.tag.split("}")[-1] not in ("script", "foreignObject")
        for key, value in item.attrib.items():
            assert not key.lower().startswith("on")
            if key.endswith("href"):
                assert value.startswith("#")


def test_install_page_matches_client_pin():
    html = read("docs/install.html")
    config = json.loads(read("clients/vscode.json"))["servers"]["open-research-hub"]
    assert " ".join([config["command"], *config["args"]]) in html
    assert 'id="vscode"' in html and "vscode:mcp/install?" in html
    assert not re.search(r"window\.open\(|location\s*=|\.click\(", html)


def test_demo_uses_public_exercise_without_external_services():
    html = read("docs/demo.html")
    assert "docs/demo.html" in read("README.md")
    assert "<noscript" in html.lower()
    assert not re.search(
        r"\b(fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|"
        r"localStorage|sessionStorage|indexedDB)|<script[^>]*\bsrc\s*=|"
        r"@import|\bsrc\s*=\s*['\"](?:https?:)?//", html, re.I
    )
    for claim in json.loads(read("examples/timed-talk.json"))["claims"]:
        assert claim["text"] in " ".join(html.split())
