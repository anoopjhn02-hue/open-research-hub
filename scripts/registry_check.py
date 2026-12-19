"""Check release identities offline. Explicit flags enable anonymous public reads."""

import argparse
import base64
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[1]
REPO = "anoopjhn02-hue/open-research-hub"
OFFICIAL = "io.modelcontextprotocol.registry/official"


def require(condition, field):
    if not condition:
        raise ValueError("Check failed for " + field)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def public_json(url):
    with urlopen(url, timeout=20) as response:
        data = response.read(4_000_001)
    require(len(data) <= 4_000_000, "public response size")
    return json.loads(data)


def check_server(server, package):
    require(server["name"] == package["mcpName"], "server name")
    require(server["version"] == package["version"], "server version")
    repo = server["repository"]
    require(repo["source"] == "github" and repo["url"].rstrip("/") ==
            "https://github.com/" + REPO, "server repository")
    require(server["packages"] == [{
        "registryType": "npm",
        "identifier": package["name"],
        "version": package["version"],
        "transport": {"type": "stdio"},
    }], "npm package and stdio transport")
    require(not server.get("remotes"), "local-only server")


def candidate():
    package = read_json(ROOT / "package.json")
    nested = read_json(ROOT / "mcp-server/package.json")
    require(package["name"] == "open-research-hub-mcp", "package name")
    require(package["repository"] == "github:" + REPO, "repository")
    require(package["mcpName"] == "io.github." + REPO, "GitHub namespace")
    require(package["bin"] == {package["name"]: "mcp-server/dist/index.js"}, "bin")
    require(re.fullmatch(r"\d+\.\d+\.\d+", package["version"]), "release version")
    require(nested["private"] is True and nested["version"] == package["version"],
            "private development package")
    check_server(read_json(ROOT / "server.json"), package)
    return package


def archive_integrity(package, directory):
    pack, = read_json(directory / "pack.json")
    for key in ("name", "version"):
        require(pack[key] == package[key], "pack " + key)
    filename = f"{package['name']}-{package['version']}.tgz"
    require(pack["filename"] == filename, "archive name")
    digest = hashlib.sha512((directory / filename).read_bytes()).digest()
    integrity = "sha512-" + base64.b64encode(digest).decode("ascii")
    require(pack["integrity"] == integrity, "local integrity")
    return integrity


def verify_public(package, integrity, registry=False):
    version = package["version"]
    npm = public_json("https://registry.npmjs.org/" + package["name"])
    require(npm["dist-tags"]["latest"] == version, "npm latest tag")
    published = npm["versions"][version]
    for key in ("name", "version", "mcpName", "bin"):
        require(published[key] == package[key], "public npm " + key)
    require(published["dist"]["integrity"] == integrity, "npm integrity")
    if registry:
        name = quote(package["mcpName"], safe="")
        record = public_json(
            f"https://registry.modelcontextprotocol.io/v0.1/servers/{name}/versions/{version}"
        )
        status = record["_meta"][OFFICIAL]
        require(status["status"] == "active" and status["isLatest"] is True,
                "active latest MCP record")
        check_server(record["server"], package)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--npm", action="store_true", help="verify public npm and pack.json")
    parser.add_argument("--registry", action="store_true", help="check npm and the public MCP listing")
    args = parser.parse_args()
    try:
        package = candidate()
        print("Local metadata verified", package["name"], package["version"])
        if args.npm or args.registry:
            integrity = archive_integrity(package, ROOT / ".preview-npm")
            verify_public(package, integrity, args.registry)
            print("Verified public npm and MCP Registry" if args.registry else "Verified public npm")
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        parser.exit(1, f"Verification failed. {error}\n")


if __name__ == "__main__":
    main()
