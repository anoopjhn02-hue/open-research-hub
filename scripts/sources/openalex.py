import os


def decode(index):
    return " ".join(
        word
        for _, word in sorted(
            (pos, word)
            for word, positions in (index or {}).items()
            for pos in positions
        )
    )


def fetch(get, query, start, end):
    params = {
        "filter": f"{query},has_abstract:true,is_retracted:false,type:article|preprint,from_publication_date:{start},to_publication_date:{end}",
        "sort": "publication_date:desc",
        "per_page": 100,
        "select": "id,ids,title,doi,authorships,abstract_inverted_index,publication_date,best_oa_location,primary_location,cited_by_count,open_access,is_retracted",
    }
    if key := os.getenv("OPENALEX_API_KEY"):
        params["api_key"] = key
    for w in get("https://api.openalex.org/works", params).json()["results"]:
        if w["is_retracted"] or not w["open_access"]["is_oa"]:
            continue
        oa = w["best_oa_location"] or {}
        loc = w["primary_location"] or {}
        yield {
            "source": "openalex",
            "id": w["id"],
            "arxiv_url": (w.get("ids") or {}).get("arxiv"),
            "title": w["title"],
            "doi": w["doi"],
            "authors": [a["author"]["display_name"] for a in w["authorships"]],
            "abstract": decode(w["abstract_inverted_index"]),
            "published_date": w["publication_date"],
            "open_access_url": w["open_access"]["oa_url"] or oa.get("landing_page_url"),
            "landing_url": loc.get("landing_page_url") or w["id"],
            "license": oa.get("license"),
            "venue": (loc.get("source") or {}).get("display_name"),
            "cited_by_count": w["cited_by_count"],
        }
