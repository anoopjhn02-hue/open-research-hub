import { article } from "./pmc.js";
import {
  alex,
  arxiv,
  crossref,
  doi,
  domains,
  enrichment,
  europe,
  list,
  works,
  type Paper,
  type Domain,
} from "./clients.js";
import { json } from "./http.js";
import { readFile } from "node:fs/promises";

export function merge(batches: Paper[][], limit: number, year = 0) {
  const seen = new Set<string>(),
    out: Paper[] = [];
  for (let i = 0; i < Math.max(...batches.map((b) => b.length)); i++)
    for (const batch of batches) {
      const r = batch[i];
      if (
        !r ||
        seen.has(r.id) ||
        (year && !(Number(r.published_date.slice(0, 4)) >= year))
      )
        continue;
      seen.add(r.id);
      out.push({ ...r, abstract: r.abstract.slice(0, 1200) });
      if (out.length === limit) return out;
    }
  return out;
}
export async function search({
  query,
  domain,
  year_from,
  limit = 10,
  open_access_only = true,
}: {
  query: string;
  domain?: Domain;
  year_from?: number;
  limit?: number;
  open_access_only?: boolean;
}) {
  const rule = domain ? domains[domain] : undefined;
  const filter = [
    rule?.openalex.split(",")[0],
    year_from ? "from_publication_date:" + year_from + "-01-01" : "",
  ]
    .filter(Boolean)
    .join(",");
  const jobs = [list(filter, limit, domain, query)];
  const phrase = query.replace(/["\\]/g, " ");
  if (rule && "arxiv" in rule)
    jobs.push(
      arxiv(
        {
          search_query: "(" + rule.arxiv + ') AND all:"' + phrase + '"',
          max_results: String(limit),
        },
        domain!,
      ),
    );
  if (domain === "health-medicine")
    jobs.push(
      europe(
        '"' +
          phrase +
          '"' +
          (year_from
            ? " AND FIRST_PDATE:[" + year_from + "-01-01 TO 2100-01-01]"
            : ""),
        limit,
      ),
    );
  const batches = await Promise.allSettled(jobs);
  const warnings = batches.flatMap((b, i) =>
    b.status === "rejected"
      ? [
          (i === 0
            ? "OpenAlex"
            : domain === "health-medicine"
              ? "Europe PMC"
              : "arXiv") + " unavailable",
        ]
      : [],
  );
  if (!open_access_only)
    warnings.push("This hub always restricts results to open access.");
  let results = merge(
    batches.flatMap((b) => (b.status === "fulfilled" ? [b.value] : [])),
    limit,
    year_from,
  );
  if (!results.length && !domain)
    results = merge([await crossref(query, limit)], limit, year_from);
  if (!results.length && batches.every((b) => b.status === "rejected"))
    throw Error("Sources unavailable");
  return { results, warnings };
}
const aid = /^(?:\d{4}\.\d{4,5}|[a-z.-]+\/\d{7})(?:v\d+)?$/i;
export async function details(identifier: string): Promise<Paper> {
  const id = identifier
    .trim()
    .replace(
      /^(arxiv:|https:\/\/arxiv.org\/abs\/|https:\/\/openalex.org\/)/i,
      "",
    );
  if (/^PMC\d+$/i.test(id))
    return (await europe("PMCID:" + id.toUpperCase(), 1))[0];
  if (aid.test(id)) return (await arxiv({ id_list: id }, "general"))[0];
  if (/^W\d+$/i.test(id))
    return alex(await json(works + "/" + id.toUpperCase()));
  const key = doi(id);
  if (!/^10\.\d{4,9}\/\S+$/.test(key)) throw Error("Invalid identifier");
  const data = await json(
    works + "/https://doi.org/" + encodeURIComponent(key),
  ).catch(() => null);
  if (data) return alex(data);
  return (await crossref(key))[0];
}
export async function full(id: string, max = 12000) {
  id = id.trim().replace(/^arxiv:/i, "");
  if (aid.test(id)) {
    const r = await details(id);
    return {
      source: r.landing_url,
      kind: "abstract only",
      text: r.abstract.slice(0, max),
      truncated: r.abstract.length > max,
    };
  }
  if (!/^PMC\d+$/i.test(id)) throw Error("Use a PMCID or arXiv ID");
  return article(id.toUpperCase(), max);
}
export async function citations(raw: string, n = 5) {
  const key = doi(raw);
  if (!/^10\.\d{4,9}\/\S+$/.test(key)) throw Error("Invalid DOI");
  const w = await json(works + "/https://doi.org/" + encodeURIComponent(key));
  const paper = alex(w);
  const ids = w.related_works
    ?.slice(0, 50)
    .map((url: string) => url.split("/").pop());
  const citing = await list("cites:" + w.id.split("/").pop(), n);
  const related = ids?.length
    ? await list("openalex_id:" + ids.join("|"), n)
    : [];
  return {
    paper,
    citing,
    related,
    enrichment: await enrichment(key).catch(() => undefined),
  };
}
export async function latest(domain: Domain, n = 10) {
  const path = "topics/" + domain + "/latest.json";
  const base = process.env.BASE_PAGES_URL;
  const data = base
    ? await json(base.replace(/\/$/, "") + "/" + path)
    : JSON.parse(
        await readFile(new URL("../../docs/" + path, import.meta.url), "utf8"),
      );
  return data.slice(0, n);
}
