"""Aggregate one batch of reviewed ORH61 drafts from stdin without saving them."""

import json
import sys

TASKS = ("compare", "evidence", "discovery", "invocation")
OUTCOMES = ("independent", "assisted", "blocked", "skipped")
BARRIERS = ("none", "navigation", "wording", "setup", "accessibility", "other")
MAX_REPORTS = 10_000
MAX_LINE_BYTES = 128


def summarize(stream):
    tasks = {
        name: {
            "attempts": 0,
            "outcomes": dict.fromkeys(OUTCOMES, 0),
            "barriers": dict.fromkeys(BARRIERS, 0),
        }
        for name in TASKS
    }
    reports = 0
    while raw := stream.readline(MAX_LINE_BYTES + 1):
        if len(raw) > MAX_LINE_BYTES or reports >= MAX_REPORTS:
            raise ValueError
        line = raw.removesuffix(b"\r\n").removesuffix(b"\n").decode("ascii")
        version, task, outcome, barrier = line.split("|")
        if (
            version != "ORH61"
            or task not in TASKS
            or outcome not in OUTCOMES
            or barrier not in BARRIERS
        ):
            raise ValueError
        counts = tasks[task]
        if outcome != "skipped":
            counts["attempts"] += 1
        counts["outcomes"][outcome] += 1
        counts["barriers"][barrier] += 1
        reports += 1
    return {"reports": reports, "tasks": tasks}


if __name__ == "__main__":
    try:
        summary = summarize(sys.stdin.buffer)
    except (ValueError, OSError):
        print("Invalid batch. Supply up to 10000 reviewed ORH61 drafts, one per line.", file=sys.stderr)
        sys.exit(2)
    print(json.dumps(summary, indent=2))
