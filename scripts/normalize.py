import html
import re
from urllib.parse import urlsplit


def clean(value):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", value or "")).split())


def url(value):
    if (
        value
        and urlsplit(value).scheme in ("http", "https")
        and urlsplit(value).hostname
        and not re.search(r'[\s<>"]', value)
    ):
        return value
    return ""


def normalize(row, domain):
    title = clean(row.get("title"))
    doi = re.sub(
        r"^(?:https?://(?:dx\.)?doi.org/|doi:\s*)",
        "",
        (row.get("doi") or "").strip().lower(),
    )
    if not re.fullmatch(r"10\.\d{4,9}/\S+", doi):
        doi = ""
    abstract = clean(row.get("abstract"))
    oa = url(row.get("open_access_url"))
    if not title or not (abstract or oa):
        return None
    # Retain public resource references even when the excerpt cuts them off.
    refs = []
    for link in re.findall(r"""https?://[^\s<>"']+""", abstract, flags=re.IGNORECASE):
        link = link.rstrip(".,;:!?)]}")
        if len(link) > 500 or "?" in link or "@" in link or "#" in link:
            continue
        if (
            re.match(
                r"https?://(?:www\.)?(?:github\.com|huggingface\.co|zenodo\.org|osf\.io|figshare\.com|dataverse\.harvard\.edu|doi\.org)/",
                link,
                re.IGNORECASE,
            )
            and link not in refs
        ):
            refs.append(link)
        if len(refs) >= 15:
            break
    if len(abstract) > 1200:
        abstract = abstract[:1199].rsplit(" ", 1)[0] + "…"
    return {
        "id": "doi:" + doi if doi else row["id"],
        "title": title,
        "authors": [clean(x) for x in row["authors"] if x],
        "published_date": row["published_date"],
        "domain": domain,
        "source": row["source"],
        "venue": clean(row.get("venue")),
        "abstract": abstract,
        **({"reference_urls": refs} if refs else {}),
        **({"arxiv_url": url(row["arxiv_url"])} if row.get("arxiv_url") else {}),
        "doi": doi,
        "open_access_url": oa,
        "landing_url": url(row.get("landing_url")),
        "cited_by_count": row.get("cited_by_count"),
        "license": row.get("license") or None,
    }


def rank(rows, limit):
    seen = set()
    titles = set()
    out = []
    for r in sorted(
        rows,
        key=lambda r: (
            bool(r["doi"]),
            bool(r["abstract"]),
            bool(r["open_access_url"]),
            r["cited_by_count"] or 0,
        ),
        reverse=True,
    ):
        title = re.sub(r"[\W_]+", "", r["title"].casefold()) or r["id"]
        if r["id"] in seen or title in titles:
            continue
        titles.add(title)
        seen.add(r["id"])
        out.append(r)
    return sorted(
        out,
        key=lambda r: (r["published_date"], r["cited_by_count"] or 0, r["id"]),
        reverse=True,
    )[:limit]
