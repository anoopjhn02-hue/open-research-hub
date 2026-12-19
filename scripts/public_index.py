"""Apply the redistribution policy to generated snapshots before publication."""

import json

from fetch_papers import CONFIG, ROOT


def allow_abstract(row):
    return (row.get("license") or "").lower().replace(" ", "-") in {
        "cc-by",
        "cc0",
        "cc0-1.0",
    }


def main():
    for slug in CONFIG["domains"]:
        path = ROOT / "docs/topics" / slug / "latest.json"
        rows = json.loads(path.read_text(encoding="utf8"))
        for row in rows:
            if not allow_abstract(row):
                row["abstract"] = ""
        path.write_text(
            json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
        )


if __name__ == "__main__":
    main()
