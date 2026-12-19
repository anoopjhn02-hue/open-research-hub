"""Check the public Pages artifact and local README artwork without network access."""

import re
from pathlib import Path
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
TOPICS = (
    "computer-science", "economics-finance", "engineering-climate",
    "health-medicine", "physics-math", "social-sciences",
)


def test_pages_files():
    docs = ROOT / "docs"
    expected = {
        "index.html", "demo.html", "install.html", "feedback.html",
        "quick-start.html", "beta.html", "beta-dashboard.html",
        "join.html", "pilot-planner.html", "llms.txt", "llms-full.txt",
    }
    expected.update(
        f"topics/{topic}/{name}" for topic in TOPICS
        for name in ("latest.json", "latest.md", "llms.txt")
    )
    assert docs.is_dir() and not docs.is_symlink()
    files = set()
    for entry in docs.rglob("*"):
        assert not entry.is_symlink(), entry
        if not entry.is_dir():
            assert entry.is_file()
            files.add(entry.relative_to(docs).as_posix())
    assert files == expected, files ^ expected


def test_readme_artwork():
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    for asset in ("assets/research-hub.svg", "assets/workflow.svg"):
        assert asset in readme
        source = (ROOT / asset).read_text(encoding="utf-8")
        assert not re.search(r"<!DOCTYPE|<\?xml-stylesheet|@import|url\(\s*[^#\s]|infinite", source, re.I)
        root = ElementTree.fromstring(source)
        assert root.findtext("{*}title") and root.findtext("{*}desc")
        assert "prefers-reduced-motion" in source and "@keyframes" in source
        for node in root.iter():
            assert node.tag.split("}")[-1] not in {"script", "foreignObject", "image", "animate", "set"}
            for attr, value in node.attrib.items():
                name = attr.split("}")[-1].lower()
                assert not name.startswith("on")
                if name == "href":
                    assert value.startswith("#")


if __name__ == "__main__":
    test_pages_files()
    test_readme_artwork()
