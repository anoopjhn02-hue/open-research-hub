"""Validate the four project agents without starting Codex or contacting a model."""

from pathlib import Path

import pytest

try:
    import tomllib
except ModuleNotFoundError:  # Python 3.10 with pytest's TOML dependency
    tomllib = pytest.importorskip("tomli")


AGENTS = Path(__file__).resolve().parents[1] / ".codex" / "agents"


@pytest.mark.parametrize("role", ["research", "implementation", "qa", "devops"])
def test_agent_role(role):
    path = AGENTS / f"{role}.toml"
    with path.open("rb") as stream:
        agent = tomllib.load(stream)

    assert agent.get("name") == f"hub_{role}"
    for key in ("description", "developer_instructions"):
        value = agent.get(key)
        assert isinstance(value, str) and value.strip(), f"{path.name} needs {key}"
