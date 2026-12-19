from xml.etree import ElementTree as ET


def fetch(get, query, start, end):
    xml = get(
        "https://export.arxiv.org/api/query",
        {
            "search_query": f"({query}) AND submittedDate:[{start:%Y%m%d}0000 TO {end:%Y%m%d}2359]",
            "sortBy": "submittedDate",
            "sortOrder": "descending",
            "max_results": 100,
        },
    ).content
    for e in ET.fromstring(xml).findall("{*}entry"):
        aid = e.findtext("{*}id").split("/")[-1]
        if aid == "api":
            raise ValueError("arXiv query failed")
        link = "https://arxiv.org/abs/" + aid
        yield {
            "source": "arxiv",
            "id": "arxiv:" + aid,
            "title": e.findtext("{*}title"),
            "authors": [a.text for a in e.findall("{*}author/{*}name")],
            "doi": e.findtext("{*}doi"),
            "published_date": e.findtext("{*}published")[:10],
            "abstract": e.findtext("{*}summary"),
            "venue": "arXiv",
            "landing_url": link,
            "open_access_url": link,
            "license": e.findtext("{*}license"),
        }
