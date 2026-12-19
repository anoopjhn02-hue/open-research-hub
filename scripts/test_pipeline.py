from build_llms_txt import manifest
from normalize import normalize, rank
from sources.openalex import decode


def test_decode():
    assert decode({"a": [0, 2], "b": [1]}) == "a b a"
    assert decode(None) == ""


def test_merge():
    row = {
        "title": "Example",
        "doi": "https://doi.org/10.1234/ABC",
        "authors": [],
        "abstract": "hi " * 600,
        "published_date": "2026-01-01",
        "source": "openalex",
    }
    a = normalize(row, "test")
    b = normalize(dict(row, title="Revised", doi="10.1234/abc"), "test")
    c = normalize(dict(row, doi="", id="x", title="EXAMPLE!"), "test")
    assert len(a["abstract"]) <= 1200
    assert rank([a, b, c], 10) == [a]
    assert not normalize(
        dict(row, abstract="", open_access_url="javascript:bad"), "test"
    )


def test_format():
    assert (
        manifest("Hub", "Intro", [("List", "latest.md")])
        == "# Hub\n\n> Intro\n\n## Resources\n\n- [List](latest.md)\n"
    )


def test_links_before_truncation():
    row = {
        "id": "w",
        "title": "Example",
        "authors": [],
        "source": "openalex",
        "published_date": "2025-01-01",
        "abstract": "test " * 350
        + "https://github.com/research/project. https://example.com/file https://github.com/test/b?token=secret",
    }
    result = normalize(row, "test")
    assert result["reference_urls"] == ["https://github.com/research/project"]
    assert "github" not in result["abstract"]
