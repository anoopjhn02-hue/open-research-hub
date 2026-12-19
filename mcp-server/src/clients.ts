import { XMLParser } from "fast-xml-parser";
import { json, request } from "./http.js";
import domains from "./domains.json" with { type: "json" };
export { domains };
export type Domain = keyof typeof domains;
export const works = "https://api.openalex.org/works";
const pmc = "https://www.ebi.ac.uk/europepmc/webservices/rest/";
const array = (x: any): any[] => (x == null ? [] : Array.isArray(x) ? x : [x]);
const plain = (s: any) =>
  String(s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export const doi = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/(dx\.)?doi.org\/|doi:\s*)/, "");
const parser = new XMLParser({
  removeNSPrefix: true,
  parseTagValue: false,
  processEntities: false,
});
export function paper(w: any, domain: string) {
  const key = doi(w.doi || "");
  return {
    arxiv_url: w.arxiv_url || undefined,
    reference_urls: w.reference_urls as string[] | undefined,
    id: key ? "doi:" + key : w.id,
    title: plain(w.title),
    authors: w.authors.filter(Boolean),
    domain,
    source: w.source,
    published_date: w.date || "",
    venue: w.venue || "",
    abstract: plain(w.abstract),
    doi: key,
    open_access_url: /^https?:\/\//.test(w.oa) ? w.oa : "",
    landing_url: w.link || "",
    license: w.license || null,
    cited_by_count: w.count ?? null,
  };
}
export type Paper = ReturnType<typeof paper>;
export function alex(w: any, domain = "general", includeFlagged = false) {
  if ((w.is_retracted && !includeFlagged) || !w.open_access?.is_oa)
    throw Error("No eligible open-access work");
  const words: string[] = [];
  for (const [word, pos] of Object.entries(w.abstract_inverted_index || {}))
    for (const n of pos as number[]) words[n] = word;
  return paper(
    {
      id: w.id,
      arxiv_url: w.ids?.arxiv,
      title: w.title,
      authors: array(w.authorships).map((a: any) => a.author?.display_name),
      source: "openalex",
      date: w.publication_date,
      venue: w.primary_location?.source?.display_name,
      doi: w.doi,
      abstract: words.join(" "),
      oa: w.open_access.oa_url || w.best_oa_location?.landing_page_url,
      link: w.primary_location?.landing_page_url || w.id,
      license: w.best_oa_location?.license,
      count: w.cited_by_count,
    },
    domain,
  );
}
type Observe = (total: unknown, records: any[]) => void;
export async function list(
  filter: string,
  n: number,
  domain = "general",
  query = "",
  observe?: Observe,
) {
  const data = await json(works, {
    filter:
      (observe ? "is_oa:true" : "is_oa:true,is_retracted:false") +
      (filter ? "," + filter : ""),
    per_page: String(n),
    ...(query ? { search: query } : { sort: "cited_by_count:desc" }),
  });
  observe?.(data.meta?.count, data.results);
  return data.results
    .filter((w: any) => w.open_access?.is_oa && (observe || !w.is_retracted))
    .map((w: any) => alex(w, domain, !!observe)) as Paper[];
}
export async function europe(query: string, n: number, observe?: Observe) {
  const data = await json(pmc + "search", {
    query:
      "(" +
      query +
      ") AND OPEN_ACCESS:y" +
      (observe ? "" : ' NOT PUB_TYPE:"Retracted Publication"'),
    format: "json",
    resultType: "core",
    pageSize: String(n),
  });
  observe?.(data.hitCount, data.resultList.result);
  return data.resultList.result
    .filter((w: any) => w.isOpenAccess === "Y")
    .map((w: any) => {
      const link = "https://europepmc.org/article/" + w.source + "/" + w.id;
      return paper(
        {
          id: "epmc:" + w.source + ":" + w.id,
          title: w.title,
          authors: array(w.authorList?.author).map((a) => a.fullName),
          source: "europe_pmc",
          doi: w.doi,
          date: w.firstPublicationDate,
          abstract: w.abstractText,
          link,
          oa: w.pmcid ? "https://europepmc.org/articles/" + w.pmcid : link,
          venue: w.journalInfo?.journal?.title,
          license: w.license,
          count: w.citedByCount,
        },
        "health-medicine",
      );
    }) as Paper[];
}
export async function arxiv(
  params: Record<string, string>,
  domain: string,
  observe?: Observe,
) {
  const xml = await request(
    "https://export.arxiv.org/api/query?" + new URLSearchParams(params),
  );
  const feed = parser.parse(xml).feed;
  const entries = array(feed.entry);
  observe?.(feed.totalResults, entries);
  return entries.map((e) => {
    const id = e.id.split("/abs/")[1];
    if (!id) throw Error("arXiv query error");
    const link = "https://arxiv.org/abs/" + id;
    return paper(
      {
        id: "arxiv:" + id,
        title: e.title,
        authors: array(e.author).map((a) => a.name),
        source: "arxiv",
        date: e.published?.slice(0, 10),
        link,
        oa: link,
        doi: e.doi,
        venue: "arXiv",
        abstract: e.summary,
        license: e.license,
      },
      domain,
    );
  });
}
export function sections(xml: string) {
  const nodes = new XMLParser({
    preserveOrder: true,
    removeNSPrefix: true,
    parseTagValue: false,
    processEntities: false,
    trimValues: false,
  }).parse(xml);
  const out: string[] = [];
  function walk(nodes: any[], inside = false) {
    for (const node of nodes) {
      const k = Object.keys(node)[0],
        value = node[k];
      if (k === "#text") {
        if (inside) out.push(value);
        continue;
      }
      if (
        !Array.isArray(value) ||
        ["ref-list", "back", "table-wrap", "fig", "permissions"].includes(k)
      )
        continue;
      const active = inside || k === "body" || k === "abstract";
      if (k === "abstract") out.push("\n## Abstract\n");
      if (active && k === "title") out.push("\n## ");
      walk(value, active);
      if (active && ["p", "title", "sec", "abstract"].includes(k))
        out.push("\n");
    }
  }
  walk(nodes);
  return out
    .join("")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
}
export const fullXML = async (id: string) =>
  sections(await request(pmc + id + "/fullTextXML"));
export async function crossref(key: string, n = 0, observe?: Observe) {
  const url = "https://api.crossref.org/works";
  const params: Record<string, string> = n
    ? {
        query: key,
        rows: String(n),
        filter: "license.url:https://creativecommons.org/licenses/by/4.0/",
      }
    : {};
  if (process.env.CONTACT_EMAIL) params.mailto = process.env.CONTACT_EMAIL;
  const { message } = await json(
    n ? url : url + "/" + encodeURIComponent(key),
    params,
  );
  if (n) observe?.(message["total-results"], message.items);
  return (n ? message.items : [message]).flatMap((w: any) => {
    const license = array(w.license).find(
      (l) =>
        /^https?:\/\/creativecommons.org\/(licenses|publicdomain)\//.test(
          l.URL,
        ) &&
        l["content-version"] === "vor" &&
        l.start?.timestamp <= Date.now(),
    );
    if (!license) return [];
    const link = "https://doi.org/" + w.DOI;
    return [
      paper(
        {
          source: "crossref",
          doi: w.DOI,
          title: w.title?.[0],
          authors: array(w.author).map((a) =>
            [a.given, a.family].filter(Boolean).join(" "),
          ),
          venue: w["container-title"]?.[0],
          abstract: w.abstract,
          oa: link,
          link,
          license: license.URL,
          count: w["is-referenced-by-count"],
          date: w.issued?.["date-parts"]?.[0]
            ?.map((v: number) => String(v).padStart(2, "0"))
            .join("-"),
        },
        "general",
      ),
    ];
  }) as Paper[];
}
export async function enrichment(key: string) {
  if (!process.env.S2_API_KEY) return;
  const data = await json(
    "https://api.semanticscholar.org/graph/v1/paper/DOI:" +
      encodeURIComponent(key),
    { fields: "tldr,openAccessPdf" },
    { "x-api-key": process.env.S2_API_KEY },
  );
  return { tldr: data.tldr?.text, openAccessPdf: data.openAccessPdf?.url };
}
