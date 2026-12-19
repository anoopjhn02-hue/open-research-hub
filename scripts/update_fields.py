"""Explicit maintainer refresh of OpenAlex CC0 field metadata. Never fetch papers."""

import json
from pathlib import Path
import re
from urllib.request import urlopen


def get(kind):
    count = None
    rows = {}
    for page in range(1, 6):
        select = "id,display_name" + (",field" if kind == "subfields" else "")
        url = f"https://api.openalex.org/{kind}?per_page=100&select={select}&page={page}&sort=id:asc"
        with urlopen(url, timeout=20) as response:
            data = json.loads(response.read(500_000))
        total = data["meta"]["count"]
        if count is None:
            count = total
        if total != count or len(data["results"]) > 100:
            raise ValueError("Inconsistent OpenAlex page")
        for row in data["results"]:
            key = number(row, kind)
            if key in rows or not re.fullmatch(r"[^\x00-\x1f]{1,200}", row["display_name"]):
                raise ValueError("Unexpected taxonomy row")
            rows[key] = row
        if len(rows) == total:
            return rows
    raise ValueError("Incomplete taxonomy")


def number(row, kind):
    match = re.fullmatch(rf"https://openalex.org/{kind}/([1-9]\d{{0,6}})", row["id"])
    if not match:
        raise ValueError("Unexpected OpenAlex identifier")
    return int(match[1])


if __name__ == "__main__":
    fields = {
        key: {"field_id": key, "name": row["display_name"], "subfields": []}
        for key, row in sorted(get("fields").items())
    }
    subfields = get("subfields")
    for key, row in sorted(subfields.items()):
        fields[number(row["field"], "fields")]["subfields"].append(
            {"subfield_id": key, "name": row["display_name"]}
        )
    if len(fields) < 25 or not all(f["subfields"] for f in fields.values()):
        raise ValueError("Missing fields")
    target = Path(__file__).resolve().parents[1] / "mcp-server/src/fields.json"
    target.write_text(json.dumps(list(fields.values()), ensure_ascii=False, indent=2) + "\n",
                      encoding="utf-8", newline="\n")
    print(f"{len(fields)} fields, {len(subfields)} subfields")
