"""Check the published launch examples offline without editing client settings."""

import json
from pathlib import Path
import re

import pytest
import yaml

try:
    import tomllib
except ModuleNotFoundError:
    tomllib = pytest.importorskip("tomli")


ROOT = Path(__file__).resolve().parents[1]
NAME = "open-research-hub"
REPO = "https://github.com/anoopjhn02-hue/open-research-hub"


def test_client_examples_pin_one_source_archive():
    clients = ROOT / "clients"
    codex = tomllib.loads((clients / "codex.toml").read_text(encoding="utf8"))
    shared = json.loads((clients / "mcp.json").read_text(encoding="utf8"))
    vscode = json.loads((clients / "vscode.json").read_text(encoding="utf8"))
    launcher = shared["mcpServers"][NAME]
    flag, archive = launcher["args"]
    assert flag == "-y"
    pin = re.fullmatch(re.escape(REPO) + r"/archive/([0-9a-f]{40})\.tar\.gz", archive)
    assert pin
    assert launcher == {"command": "npx", "args": [flag, archive]}
    assert codex["mcp_servers"][NAME] == {**launcher, "startup_timeout_sec": 120}
    assert vscode["servers"][NAME] == {**launcher, "type": "stdio"}

    readme = (ROOT / "README.md").read_text(encoding="utf8")
    assert f"source revision]({REPO}/tree/{pin[1]})" in readme
    assert f"codex mcp add {NAME} -- npx -y {archive}" in readme
    archives = re.findall(re.escape(REPO) + r"/archive/[^\s\"')]+", readme)
    assert set(archives) == {archive}


def test_compatibility_issue_form():
    path = ROOT / ".github" / "ISSUE_TEMPLATE" / "compatibility.yml"
    form = yaml.safe_load(path.read_text(encoding="utf8"))
    assert form["name"] and form["description"]
    ids = set()
    required = set()
    for entry in form["body"]:
        attrs = entry["attributes"]
        kind = entry["type"]
        if kind == "markdown":
            assert attrs["value"]
            continue
        assert kind in {"dropdown", "input", "textarea", "checkboxes"}
        assert attrs["label"]
        key = entry["id"]
        assert re.fullmatch(r"[a-zA-Z0-9_-]+", key) and key not in ids
        ids.add(key)
        if kind in {"dropdown", "checkboxes"}:
            assert attrs["options"]
        if entry.get("validations", {}).get("required") is True:
            required.add(key)
    assert {"client", "runtime", "stage", "reproduction", "result"} <= required
