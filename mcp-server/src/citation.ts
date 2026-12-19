import { z } from "zod";
import { doi } from "./clients.js";
import { json } from "./http.js";
import { quoteField, validDOI, analyzeText } from "./fulltext.js";

const identifier = z.string().trim().max(300).refine(validDOI);
const field = z.string().trim().min(1).max(500);
export const citationSchema = z.object({
  doi: identifier,
  title: z.string().trim().min(1).max(2000).optional(),
  first_author_family: field.optional(),
  first_author_full: field
    .optional()
    .describe(
      "Given names followed by family name. Compared only when the registry supplies both parts.",
    ),
  year: z.number().int().min(1000).max(2100).optional(),
  venue: field.optional(),
  citing_doi: identifier.optional(),
  quote: quoteField.optional(),
});
type Metadata = {
  title?: string;
  first_author_family?: string;
  first_author_full?: string;
  years: number[];
  venue?: string;
  type?: string;
};
function fullName(given: unknown, family: unknown) {
  if (
    typeof given !== "string" ||
    typeof family !== "string" ||
    !given.trim() ||
    !family.trim()
  )
    return undefined;
  return given.trim() + " " + family.trim();
}
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[.,:;!?“”"'‘’()[\]]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
const cross = (key: string) =>
  "https://api.crossref.org/works/" + encodeURIComponent(key);
async function crossRecord(key: string) {
  const m = (await json(cross(key))).message;
  if (doi(m?.DOI ?? "") !== key) throw Error("Unexpected DOI");
  return m;
}
type Lookup = {
  registry: string;
  url: string;
  data?: Metadata;
  status: "found" | "not_found" | "unavailable";
};
async function lookup(
  key: string,
  registry: "Crossref" | "DataCite",
): Promise<Lookup> {
  const url =
    registry === "Crossref"
      ? cross(key)
      : "https://api.datacite.org/dois/" +
        key.split("/").map(encodeURIComponent).join("/");
  try {
    let data: Metadata;
    if (registry === "Crossref") {
      const m = await crossRecord(key);
      const years = [
        "published",
        "published-print",
        "published-online",
        "issued",
      ]
        .map((f) => m[f]?.["date-parts"]?.[0]?.[0])
        .filter(Number.isInteger);
      data = {
        title: m.title?.[0]?.replace(/<\/?[^>]+>/g, ""),
        first_author_family: m.author?.[0]?.family,
        first_author_full: fullName(
          m.author?.[0]?.given,
          m.author?.[0]?.family,
        ),
        years: [...new Set<number>(years)],
        venue: m["container-title"]?.[0],
        type: m.type,
      };
    } else {
      const r = (await json(url)).data;
      if (doi(r?.id ?? "") !== key) throw Error("Unexpected DOI");
      const a = r.attributes;
      data = {
        title: a.titles?.[0]?.title,
        first_author_family: a.creators?.[0]?.familyName,
        first_author_full: fullName(
          a.creators?.[0]?.givenName,
          a.creators?.[0]?.familyName,
        ),
        years: Number.isInteger(a.publicationYear) ? [a.publicationYear] : [],
        venue: a.container?.title,
        type: a.types?.resourceTypeGeneral,
      };
    }
    return { registry, url, data, status: "found" };
  } catch (e) {
    return {
      registry,
      url,
      status:
        e instanceof Error && e.message.endsWith(" HTTP 404")
          ? "not_found"
          : "unavailable",
    };
  }
}
async function relation(from: string, target: string) {
  const source = cross(from);
  try {
    const r = await crossRecord(from);
    const references = Array.isArray(r.reference) ? r.reference : [];
    const linked = references.filter(
      (x: any) => typeof x?.DOI === "string" && x.DOI,
    );
    const match = linked.find((x: any) => doi(x.DOI) === target);
    return {
      from,
      to: target,
      source,
      reference_count: references.length,
      with_doi: linked.length,
      status: match ? "listed" : linked.length ? "not_observed" : "unknown",
      reference_key: match?.key,
    };
  } catch {
    return { from, to: target, source, status: "unavailable" };
  }
}
export function compareMetadata(
  p: z.infer<typeof citationSchema>,
  sources: Lookup[],
) {
  const metadata = sources.at(-1)?.data;
  const checks = [];
  for (const field of [
    "title",
    "first_author_family",
    "first_author_full",
    "year",
    "venue",
  ] as const) {
    const expected = p[field];
    if (expected === undefined) continue;
    const actual = field === "year" ? metadata?.years : metadata?.[field];
    const status =
      !actual || !actual.length
        ? "unknown"
        : Array.isArray(actual)
          ? actual.includes(Number(expected))
            ? "match"
            : "mismatch"
          : clean(actual) === clean(String(expected))
            ? "match"
            : "mismatch";
    checks.push({ field, expected, actual, status });
  }
  const status = !metadata
    ? sources.every((r) => r.status === "not_found")
      ? "not_found"
      : "unavailable"
    : !checks.length
      ? "doi_found"
      : checks.some((c) => c.status === "mismatch")
        ? "metadata_mismatch"
        : checks.some((c) => c.status === "unknown")
          ? "incomplete"
          : "supplied_fields_match";
  return { checks, status };
}
export async function verifyCitation(input: z.input<typeof citationSchema>) {
  const p = citationSchema.parse(input),
    key = doi(p.doi);
  const sources = [await lookup(key, "Crossref")];
  if (!sources[0].data) sources.push(await lookup(key, "DataCite"));
  const { checks, status } = compareMetadata(p, sources);
  const [reference, quotation] = await Promise.all([
    p.citing_doi ? relation(doi(p.citing_doi), key) : undefined,
    p.quote
      ? analyzeText({ identifier: key, quote: p.quote })
          .then((t) => ({
            ...t.quotation,
            pmcid: t.pmcid,
            source: t.source,
            format: t.format,
          }))
          .catch(() => ({ status: "unavailable" }))
      : undefined,
  ]);
  return {
    doi: key,
    status,
    sources,
    checks,
    reference,
    quotation,
    scope:
      "Status covers supplied registry fields only. Family names alone cannot identify authors. Compare full names in given then family order. Check initials, name order, transliteration and online versus print years manually. Reference lists can be partial. Quotes use case-sensitive whitespace-normalized body paragraphs. None of these checks establishes claim support, publication quality or retraction status.",
  };
}
