"""Validate project agents without starting Codex or contacting a model."""

from pathlib import Path

import pytest
import json

try:
    import tomllib
except ModuleNotFoundError:  # Python 3.10 with pytest's TOML dependency
    tomllib = pytest.importorskip("tomli")


AGENTS = Path(__file__).resolve().parents[1] / ".codex" / "agents"


@pytest.mark.parametrize("role", ["research", "implementation", "qa", "devops", "visual_planner"])
def test_agent_role(role):
    path = AGENTS / f"{role}.toml"
    with path.open("rb") as stream:
        agent = tomllib.load(stream)

    assert agent.get("name") == f"hub_{role}"
    for key in ("description", "developer_instructions"):
        value = agent.get(key)
        assert isinstance(value, str) and value.strip(), f"{path.name} needs {key}"


def test_research_handoffs():
    root = AGENTS.parents[1]
    profile = tomllib.loads((AGENTS / "research.toml").read_text(encoding="utf8"))
    assert "deep research" in profile["developer_instructions"].lower()
    path = root / "quality-briefs.jsonl"
    briefs = [json.loads(s) for s in path.read_text(encoding="utf8").splitlines()]
    assert briefs and len({b["id"] for b in briefs}) == len(briefs)
    for b in briefs:
        assert set(b["to"]) == {"architecture", "hub_implementation", "hub_qa"}
        assert b["from"] == "hub_research"
        assert b["evidence"] and all(url.startswith("https://") for url in b["evidence"])
        assert all(b[k] for k in ("task", "base", "finding", "limits", "decision", "acceptance"))
