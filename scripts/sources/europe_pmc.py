def fetch(get, query, start, end):
    data = get(
        "https://www.ebi.ac.uk/europepmc/webservices/rest/search",
        {
            "query": f'{query} AND HAS_ABSTRACT:y AND FIRST_PDATE:[{start} TO {end}] NOT PUB_TYPE:"Retracted Publication" sort_date:y',
            "format": "json",
            "resultType": "core",
            "pageSize": 100,
        },
    ).json()
    for w in data["resultList"]["result"]:
        if w.get("isOpenAccess") != "Y":
            continue
        link = "https://europepmc.org/article/" + w["source"] + "/" + w["id"]
        yield {
            "source": "europe_pmc",
            "id": "epmc:" + w["source"] + ":" + w["id"],
            "doi": w.get("doi"),
            "title": w["title"],
            "authors": [
                a.get("fullName") for a in w.get("authorList", {}).get("author", [])
            ],
            "published_date": w.get("firstPublicationDate", ""),
            "venue": w.get("journalInfo", {}).get("journal", {}).get("title"),
            "abstract": w.get("abstractText"),
            "landing_url": link,
            "open_access_url": "https://europepmc.org/articles/" + w["pmcid"]
            if w.get("pmcid")
            else link,
            "license": w.get("license"),
            "cited_by_count": w.get("citedByCount"),
        }
