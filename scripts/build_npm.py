"""Prepare an npm-only archive from a clean commit. Never install or publish."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / ".preview-npm"


def check_head(expected, require_clean):
    head = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
    ).strip()
    if expected and expected != head:
        raise SystemExit("HEAD does not match the requested commit.")
    if require_clean:
        subprocess.run(["git", "diff", "--exit-code", "--quiet", "HEAD"], cwd=ROOT, check=True)
    return head


def prepare(tree):
    topics = tree / "docs/topics"
    domains = json.loads((tree / "mcp-server/dist/domains.json").read_bytes())
    paths = set(topics.glob("*/latest.json"))
    if len(paths) != 6 or {p.parent.name for p in paths} != set(domains):
        raise SystemExit("Unexpected set of snapshot files.")
    for path in paths:
        rows = json.loads(path.read_bytes())
        for row in rows:
            row["abstract"] = ""
        path.write_text(
            json.dumps(rows, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8", newline="\n",
        )

    package = json.loads((tree / "package.json").read_bytes())
    notice = f"""
> **npm edition · metadata-only snapshot.** Offline text search uses titles
> without abstract excerpts, so matches can differ from the GitHub edition.
> Paper metadata comes from [OpenAlex](https://openalex.org/),
> [arXiv](https://arxiv.org/) and [Europe PMC](https://europepmc.org/).
> Follow each record's original source link for the paper and its terms.
> See [CSL attribution](csl/NOTICE.md) for citation styles and locale credits.

Run `npx -y {package['name']}@{package['version']}` for this edition.
Append `--doctor` only for a terminal check. The GitHub shortcuts below
use a separate pinned archive.
"""
    readme = tree / "README.md"
    heading, body = readme.read_text(encoding="utf-8").split("\n", 1)
    readme.write_text(heading + "\n" + notice + body, encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", help="Build this full HEAD commit ID, ignoring local edits")
    commit = parser.parse_args().commit
    head = check_head(commit, commit is None)
    npm = shutil.which("npm")
    if not npm:
        raise SystemExit("npm is required.")
    OUTPUT.mkdir(exist_ok=True)
    if OUTPUT.resolve() != OUTPUT:
        raise SystemExit("Unexpected output directory.")
    with TemporaryDirectory(dir=OUTPUT) as work:
        tree = Path(work) / "source"
        archive = Path(work) / "source.tar"
        subprocess.run(
            ["git", "archive", "--format=tar", "-o", archive, head],
            cwd=ROOT, check=True,
        )
        with tarfile.open(archive) as tracked:
            if any(not (m.isfile() or m.isdir()) for m in tracked):
                raise SystemExit("Unexpected non-regular entry in source tree.")
            tracked.extractall(tree, filter="data")
        prepare(tree)
        report = subprocess.check_output(
            [npm, "pack", "--ignore-scripts", "--json"], cwd=tree
        )
        subprocess.run(
            ["node", "scripts/check-package.mjs"], input=report, cwd=tree, check=True
        )
        pack, = json.loads(report)
        filename = pack["filename"]
        if Path(filename).name != filename:
            raise SystemExit("Unexpected archive path.")
        check_head(head, commit is None)
        receipt = Path(work) / "pack.json"
        receipt.write_bytes(report)
        (tree / filename).replace(OUTPUT / filename)
        receipt.replace(OUTPUT / receipt.name)
        print(f"Commit {head}  Output .preview-npm/{filename}")


if __name__ == "__main__":
    main()
