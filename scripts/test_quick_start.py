"""Public-page contracts that CI can check without a browser or network."""

from html.parser import HTMLParser
import json
from pathlib import Path
import re

import pytest


ROOT = Path(__file__).resolve().parents[1]


class Page(HTMLParser):
    def __init__(self, name):
        super().__init__()
        self.source = (ROOT / "docs" / name).read_text(encoding="utf8")
        self.tags = []
        self.feed(self.source)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


@pytest.mark.parametrize("name", ["quick-start.html", "feedback.html"])
def test_local_only(name):
    page = Page(name)
    ids = [attrs["id"] for _, attrs in page.tags if "id" in attrs]
    assert len(set(ids)) == len(ids)
    assert "default-src 'none'" in page.source
    assert "form-action 'none'" in page.source
    assert not re.search(
        r"fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|"
        r"indexedDB|document\.cookie|location\.search|URLSearchParams",
        page.source, re.I,
    )
    for tag, attrs in page.tags:
        assert not (tag in {"script", "iframe", "img"} and "src" in attrs)
        assert "action" not in attrs and "formaction" not in attrs
        if attrs.get("target") == "_blank":
            assert "noreferrer" in attrs.get("rel", "").split()


def test_quick_start_paths():
    page = Page("quick-start.html")
    ids = {attrs["id"] for _, attrs in page.tags if "id" in attrs}
    assert {"student", "researcher"} <= ids
    links = [attrs["href"] for tag, attrs in page.tags if tag == "a"]
    for target in ("demo.html", "install.html", "feedback.html"):
        assert links.count(target) >= 2
    assert "docs/quick-start.html" in json.loads(
        (ROOT / "package.json").read_text(encoding="utf8")
    )["files"]
    assert "quick-start.html" in Page("index.html").source


def test_feedback_file_is_explicit():
    page = Page("feedback.html")
    buttons = {attrs.get("id") for tag, attrs in page.tags if tag == "button"}
    assert {"download", "share", "clear", "copy"} <= buttons
    assert "orh-feedback.txt" in page.source
    assert "revokeObjectURL" in page.source
