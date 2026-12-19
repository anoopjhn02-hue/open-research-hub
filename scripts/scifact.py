"""Validate a local BEIR SciFact archive and stream only the retrieval split to Node."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIGEST = "536e14446a0ba56ed1398ab1055f39fe852686ecad24a6306c80c490fa8e0165"


def dataset(path):
    archive = Path(path)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected SciFact archive. Check the BEIR download and release.")
    with zipfile.ZipFile(archive) as data:
        def rows(name):
            with data.open("scifact/" + name + ".jsonl") as stream:
                return [json.loads(line) for line in stream]

        papers = rows("corpus")
        queries = rows("queries")
        corpus_ids = {item["_id"] for item in papers}
        texts = {item["_id"]: item["text"] for item in queries}
        labels = {}
        lines = data.read("scifact/qrels/test.tsv").decode().splitlines()
        if lines[0] != "query-id\tcorpus-id\tscore":
            raise ValueError("Unexpected labels")
        for row in lines[1:]:
            q, d, score = row.split("\t")
            if q not in texts or d not in corpus_ids or score != "1":
                raise ValueError("Invalid test judgment")
            labels.setdefault(q, []).append(d)
        if (len(papers), len(corpus_ids), len(labels), sum(len(set(ids)) for ids in labels.values())) != (5183, 5183, 300, 339):
            raise ValueError("Incomplete SciFact test split")
        return {
            "archive_sha256": DIGEST,
            "documents": [{"id": d["_id"], "title": d["title"], "abstract": d["text"]} for d in papers],
            "queries": [{"id": q, "text": texts[q]} for q in labels],
            "judgments": labels,
        }


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[2:] not in ([], ["--hybrid"]):
        raise SystemExit("Usage: python scripts/scifact.py path/to/scifact.zip [--hybrid]")
    subprocess.run(
        ["node", str(ROOT / "mcp-server/tests/scifact.mjs"), *sys.argv[2:]],
        input=json.dumps(dataset(sys.argv[1])).encode(),
        check=True,
    )
