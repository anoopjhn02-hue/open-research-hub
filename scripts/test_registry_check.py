"""Synthetic registry receipts. These tests never use credentials or network."""

import base64
import hashlib
import json

import pytest

import registry_check as check


def test_default_offline(monkeypatch, capsys):
    monkeypatch.setattr("sys.argv", ["registry_check.py"])
    monkeypatch.setattr(check, "public_json", lambda _: pytest.fail("Unexpected lookup"))
    check.main()
    assert "Local metadata verified" in capsys.readouterr().out


def test_integrity_binds_archive(tmp_path):
    package = check.candidate()
    name = f"{package['name']}-{package['version']}.tgz"
    archive = tmp_path / name
    archive.write_bytes(b"test bytes")
    digest = hashlib.sha512(archive.read_bytes()).digest()
    integrity = "sha512-" + base64.b64encode(digest).decode("ascii")
    pack = dict(package, filename=name, integrity=integrity)
    (tmp_path / "pack.json").write_text(json.dumps([pack]), encoding="utf8")
    assert check.archive_integrity(package, tmp_path) == integrity
    archive.write_bytes(b"changed")
    with pytest.raises(ValueError, match="local integrity"):
        check.archive_integrity(package, tmp_path)


@pytest.fixture
def responses(monkeypatch):
    package = check.candidate()
    version = package["version"]
    npm = {
        "dist-tags": {"latest": version},
        "versions": {version: dict(package, dist={"integrity": "fixture"})},
    }
    record = {
        "server": check.read_json(check.ROOT / "server.json"),
        "_meta": {check.OFFICIAL: {"status": "active", "isLatest": True}},
    }
    calls = []

    def lookup(url):
        calls.append(url)
        if url == "https://registry.npmjs.org/open-research-hub-mcp":
            return npm
        assert url == (
            "https://registry.modelcontextprotocol.io/v0.1/servers/"
            f"io.github.anoopjhn02-hue%2Fopen-research-hub/versions/{version}"
        )
        return record

    monkeypatch.setattr(check, "public_json", lookup)
    return package, npm, record, calls


@pytest.mark.parametrize("registry", [False, True])
def test_public_readback(responses, registry):
    package, _, _, calls = responses
    check.verify_public(package, "fixture", registry)
    assert len(calls) == (2 if registry else 1)


@pytest.mark.parametrize("key", ["name", "version", "mcpName", "bin", "dist", "latest"])
def test_bad_npm_stops_before_registry(responses, key):
    package, npm, _, calls = responses
    if key == "latest":
        npm["dist-tags"]["latest"] = "wrong"
    else:
        npm["versions"][package["version"]][key] = (
            {"integrity": "wrong"} if key == "dist" else "wrong"
        )
    with pytest.raises(ValueError):
        check.verify_public(package, "fixture", True)
    assert len(calls) == 1


@pytest.mark.parametrize("key", [
    "name", "version", "remotes", "repository", "transport", "identifier", "status", "isLatest"
])
def test_bad_mcp_record(responses, key):
    package, _, record, _ = responses
    server = record["server"]
    if key in {"status", "isLatest"}:
        record["_meta"][check.OFFICIAL][key] = "wrong"
    elif key in {"identifier", "transport"}:
        server["packages"][0][key] = "wrong"
    elif key == "repository":
        server["repository"]["url"] = "https://example.invalid"
    else:
        server[key] = "wrong"
    with pytest.raises(ValueError):
        check.verify_public(package, "fixture", True)
