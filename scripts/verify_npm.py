"""Verify the npm release against committed sources without extracting or running it."""

import base64
from fnmatch import fnmatchcase
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tarfile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / ".preview-npm"
NAME = "open-research-hub-mcp"
SERVER = "io.github.anoopjhn02-hue/open-research-hub"
CLI = "mcp-server/dist/index.js"
SECRET = re.compile(
    rb"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:npm_|gh[pousr]_|github_pat_)[A-Za-z0-9_]{30,}"
    rb"|//registry\.npmjs\.org/:_authToken=\S+|[A-Za-z]:[\\/]Users[\\/]", re.I
)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def expected_files():
    raw = subprocess.check_output(["git", "archive", "--format=tar", "HEAD"], cwd=ROOT)
    with tarfile.open(fileobj=io.BytesIO(raw)) as source:
        manifest = json.load(source.extractfile("package.json"))
        version = manifest["version"]
        require(manifest["name"] == NAME and manifest["mcpName"] == SERVER, "Wrong npm identity")
        require(manifest["license"] == "MIT" and not manifest.get("scripts"), "Unexpected license or scripts")
        require(manifest["bin"] == {NAME: CLI} and source.getmember(CLI).mode & 0o111, "Bad CLI")
        patterns = ["package.json", "README.md", *manifest["files"]]
        files = {}
        for item in source:
            path = item.name
            if not item.isfile():
                continue
            if re.fullmatch(r"mcp-server/dist/[\w-]+\.(?:js|json)", path) or any(
                path.count("/") == pattern.count("/") and fnmatchcase(path, pattern)
                for pattern in patterns
            ):
                files[path] = source.extractfile(item).read()
    require(files[CLI].startswith(b"#!/usr/bin/env node\n"), "Bad CLI shebang")
    require(files["LICENSE"].startswith(b"MIT License") and files["csl/NOTICE.md"], "License missing")
    registry = json.loads(files["server.json"])
    require(registry["name"] == SERVER and registry["version"] == version, "Registry mismatch")
    require(registry["packages"] == [dict(registryType="npm", identifier=NAME,
                                           version=version, transport={"type": "stdio"})],
            "Registry package mismatch")
    domains = json.loads(files["mcp-server/dist/domains.json"])
    require(len(domains) == 6, "Unexpected topic count")
    for domain in domains:
        path = f"docs/topics/{domain}/latest.json"
        papers = json.loads(files[path])
        require(bool(papers), "Empty topic")
        for paper in papers:
            paper["abstract"] = ""
        files[path] = (json.dumps(papers, ensure_ascii=False, indent=2) + "\n").encode()
    return files, version


def verify_readme(data, original, version):
    heading, body = original.split(b"\n", 1)
    require(data.startswith(heading + b"\n") and data.endswith(body), "README changed")
    notice = data[len(heading) + 1:-len(body)]
    require(b"<" not in notice and re.findall(rb"\]\(([^)]+)\)", notice) == [
        b"https://openalex.org/", b"https://arxiv.org/", b"https://europepmc.org/", b"csl/NOTICE.md"
    ], "Unexpected npm notice links")
    require(0 < len(notice) < 1024 and all(word in notice for word in (
        b"metadata-only", b"OpenAlex", b"arXiv", b"Europe PMC", b"csl/NOTICE.md",
        f"npx -y {NAME}@{version}".encode(),
    )), "Invalid npm notice")


def inspect_tar(blob, pack, expected):
    digest = "sha512-" + base64.b64encode(hashlib.sha512(blob).digest()).decode()
    require(digest == pack["integrity"], "Archive integrity mismatch")
    seen = {}
    with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as archive:
        for item in archive:
            path = item.name.removeprefix("package/")
            require(item.name == "package/" + path and path in expected and path not in seen,
                    "Unexpected or duplicate path")
            require(item.isfile() and not item.issparse() and item.mode in (0o644, 0o755),
                    "Unsafe archive member")
            require(item.size <= len(expected[path]) + 1024, "Oversized member")
            data = archive.extractfile(item).read()
            require(not SECRET.search(data), "Potential secret or machine path")
            if path == "README.md":
                verify_readme(data, expected[path], pack["version"])
            else:
                require(data == expected[path], "Packed content mismatch: " + path)
            seen[path] = item.size
    require(seen.keys() == expected.keys(), "Missing files")
    require(len(pack["files"]) == len(seen) and
            {f["path"]: f["size"] for f in pack["files"]} == seen, "File inventory mismatch")


def main():
    files, version = expected_files()
    pack, = json.loads((OUTPUT / "pack.json").read_bytes())
    filename = f"{NAME}-{version}.tgz"
    require(pack["name"] == NAME and pack["version"] == version and
            pack["filename"] == filename, "Unexpected release")
    inspect_tar((OUTPUT / filename).read_bytes(), pack, files)
    print(f"{filename} verified against HEAD, {len(files)} files, {pack['integrity']}")


if __name__ == "__main__":
    main()
