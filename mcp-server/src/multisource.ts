import { randomUUID } from "node:crypto";
import { withoutCache } from "./http.js";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { list, europe, arxiv, crossref, doi, type Paper } from "./clients.js";
import { validDOI } from "./fulltext.js";
import { arxivId } from "./evidence.js";
import { LibraryError, transaction } from "./personal.js";

import { integrity, type Lead } from "./integrity.js";
const providers = ["openalex", "arxiv", "europe_pmc", "crossref"] as const;
type Provider = (typeof providers)[number];
const provider = z.enum(providers);
export const indexName = z.string().trim().min(1).max(100);
const query = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/[\p{L}\p{N}]/u);
const revision = z.uuid();
const page = {
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(25).optional(),
};
export const buildSchema = z.object({
  index_name: indexName,
  query,
  sources: z.array(provider).min(1).max(4).optional(),
  per_source: z.number().int().min(1).max(50).optional(),
  revision: revision.optional(),
});
const year = z.number().int().min(1000).max(2100);
export const searchSchema = z.object({
  index_name: indexName,
  query: query.optional(),
  source: provider.optional(),
  year_from: year.optional(),
  year_to: year.optional(),
  has_abstract: z.boolean().optional(),
  revision: revision.optional(),
  ...page,
});
export const listSchema = z.object(page);
export const dropSchema = z.object({
  index_name: indexName,
  revision,
  confirm: z.literal(true),
});

type Entry = {
  record_url?: string;
  id: string;
  title: string;
  authors: string[];
  year?: number;
  doi?: string;
  url: string;
  license?: string;
  abstract?: string;
  rank: number;
};
type Batch = {
  source: Provider;
  status: "ok" | "unavailable" | "retained";
  total_available?: number | null;
  sampled_count?: number;
  fetched?: string;
  entries: Entry[];
};
export type Saved = {
  integrity_leads?: Lead[];
  index_name: string;
  query: string;
  per_source: number;
  revision: string;
  updated: string;
  batches: Batch[];
};
function url(s: string) {
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
      ? u.href
      : undefined;
  } catch {
    return undefined;
  }
}
function entry(p: Paper, i: number): Entry[] {
  const title = p.title?.trim();
  const link = url(p.open_access_url) || url(p.landing_url);
  if (!title || !link || typeof p.id !== "string" || !p.id.trim()) return [];
  const key = p.doi && validDOI(p.doi) ? doi(p.doi) : undefined;
  const aid =
    arxivId(p.id) || arxivId(p.landing_url || "") || (key && arxivId(key));
  if (!key && !aid && p.id.startsWith("doi:")) return [];
  const id = key && !arxivId(key) ? "doi:" + key : aid ? "arxiv:" + aid : p.id;
  const license = typeof p.license === "string" ? p.license : undefined;
  const allowed =
    /^(?:cc-by|cc0(?:-1\.0)?|https?:\/\/creativecommons\.org\/(?:licenses\/by\/[\d.]+|publicdomain\/zero\/1\.0)\/?)$/i.test(
      license?.replace(/ /g, "-") ?? "",
    );
  return [
    {
      id,
      title: title.slice(0, 1500),
      authors: p.authors
        .filter((s: unknown) => typeof s === "string")
        .slice(0, 20)
        .map((a: string) => a.slice(0, 150)),
      year: Number(p.published_date?.slice(0, 4)) || undefined,
      doi: key,
      url: link,
      record_url: url(p.landing_url),
      license,
      abstract: allowed ? p.abstract?.slice(0, 1200) || undefined : undefined,
      rank: i + 1,
    },
  ];
}
function parseTotal(value: unknown): number | null {
  const n =
    typeof value === "string" && /^\d+$/.test(value.trim())
      ? Number(value)
      : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function coverage(batches: Batch[]) {
  const warning =
    "Provider results exceed this bounded sample. Narrow the query or split it into sub-topics before screening.";
  const sources = batches.map(({ entries, ...meta }) => {
    const total_available = meta.total_available ?? null,
      sampled_count = entries.length;
    return {
      ...meta,
      total_available,
      sampled_count,
      count: sampled_count,
      coverage_warning:
        total_available !== null && total_available > sampled_count
          ? warning
          : undefined,
    };
  });
  return {
    sources,
    coverage_warning: sources.some((s) => s.coverage_warning)
      ? warning
      : undefined,
  };
}
async function fetchBatch(source: Provider, q: string, n: number) {
  const phrase = '"' + q.replace(/["\\]/g, " ") + '"';
  let total_available: number | null = null;
  let leads: Lead[] = [];
  const observe = (value: unknown, records: any[]) => {
    total_available = parseTotal(value);
    leads = integrity(source, records.slice(0, n));
  };
  const papers = await (source === "openalex"
    ? list("", n, "general", q, observe)
    : source === "arxiv"
      ? arxiv(
          {
            search_query: "all:" + phrase,
            max_results: String(n),
            sortBy: "relevance",
          },
          "general",
          observe,
        )
      : source === "europe_pmc"
        ? europe(phrase, n, observe)
        : crossref(q, n, observe));
  const entries = papers.slice(0, n).flatMap(entry);
  return { leads, entries, total_available, sampled_count: entries.length };
}
export function combine(batches: Batch[]) {
  const groups = new Map<string, Array<{ item: Entry; batch: Batch }>>();
  for (const batch of batches)
    for (const item of batch.entries) {
      const group = groups.get(item.id) ?? [];
      if (!group.some((r) => r.batch.source === batch.source))
        group.push({ item, batch });
      groups.set(item.id, group);
    }
  return [...groups.values()]
    .map((group) => {
      group.sort(
        (a, b) =>
          Number(a.batch.status !== "ok") - Number(b.batch.status !== "ok") ||
          a.item.rank - b.item.rank,
      );
      const primary = group[0].item;
      const excerpt = group.find((r) => r.item.abstract);
      const score = group.reduce((v, r) => v + 1 / (60 + r.item.rank), 0);
      return {
        id: primary.id,
        title: primary.title,
        authors: primary.authors,
        year: group.find((r) => r.item.year)?.item.year,
        doi: group.find((r) => r.item.doi)?.item.doi,
        url: primary.url,
        abstract: excerpt?.item.abstract,
        abstract_source: excerpt?.batch.source,
        score: +score.toFixed(8),
        sources: group.map(({ item, batch }) => ({
          provider: batch.source,
          record_url: item.record_url,
          url: item.url,
          rank: item.rank,
          license: item.license,
          year: item.year,
          status: batch.status,
          fetched: batch.fetched,
          ...(primary.title === item.title
            ? {}
            : { alternate_title: item.title }),
        })),
      };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
export function summary(s: Saved, rows: ReturnType<typeof combine>) {
  const { batches, ...info } = s;
  const total = batches.reduce((n, b) => n + b.entries.length, 0);
  return {
    ...info,
    ...coverage(batches),
    records: total,
    unique: rows.length,
    duplicates: total - rows.length,
    with_abstract: rows.filter((r) => r.abstract).length,
    partial: batches.some((b) => b.status !== "ok"),
  };
}
function exists(db: DatabaseSync) {
  return !!db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_indexes'",
    )
    .get();
}
export function load(db: DatabaseSync, name: string): Saved | undefined {
  const row =
    exists(db) &&
    db.prepare("SELECT data FROM research_indexes WHERE name=?").get(name);
  return row ? JSON.parse(String(row.data)) : undefined;
}
function check(current: Saved | undefined, expected?: string) {
  if (current?.revision !== expected)
    throw new LibraryError(
      "Index changed or name already used. Check list_research_indexes and supply the current revision to refresh.",
    );
}
export async function buildIndex(input: z.input<typeof buildSchema>) {
  const p = buildSchema.parse(input);
  const before = await transaction(false, (db) => load(db, p.index_name));
  check(before, p.revision);
  const saved = await fetchSnapshot(p, before);
  const info = summary(saved, combine(saved.batches));
  return transaction(true, (db) => {
    check(load(db, p.index_name), p.revision);
    db.exec(
      "CREATE TABLE IF NOT EXISTS research_indexes(name TEXT PRIMARY KEY,updated TEXT NOT NULL,info TEXT NOT NULL,data TEXT NOT NULL)",
    );
    db.prepare("INSERT OR REPLACE INTO research_indexes VALUES(?,?,?,?)").run(
      p.index_name,
      saved.updated,
      JSON.stringify(info),
      JSON.stringify(saved),
    );
    return info;
  });
}

export async function fetchSnapshot(
  p: z.infer<typeof buildSchema>,
  before?: Saved,
): Promise<Saved> {
  const sources = p.sources
    ? [...new Set(p.sources)]
    : (before?.batches.map((b) => b.source) ?? providers);
  const n = p.per_source ?? before?.per_source ?? 10;
  if (
    before &&
    (before.query !== p.query ||
      before.per_source !== n ||
      sources.join() !== before.batches.map((b) => b.source).join())
  )
    throw new LibraryError(
      "Use the original query and settings to refresh or choose a new index name.",
    );
  const replies = await Promise.allSettled(
    sources.map((s) => withoutCache(() => fetchBatch(s, p.query, n))),
  );
  const updated = new Date().toISOString();
  const signals: Lead[] = [];
  const batches: Batch[] = replies.map((r, i) => {
    if (r.status === "fulfilled") {
      const { leads, ...batch } = r.value;
      signals.push(...leads);
      return {
        source: sources[i],
        status: "ok",
        ...batch,
        fetched: updated,
      };
    }
    const old = before?.batches[i];
    if (old?.fetched)
      signals.push(
        ...(before?.integrity_leads ?? []).filter(
          (x) => x.source === old.source,
        ),
      );
    return old?.fetched
      ? { ...old, status: "retained" }
      : {
          source: sources[i],
          status: "unavailable",
          entries: [],
          total_available: null,
          sampled_count: 0,
        };
  });
  if (!batches.some((b) => b.status === "ok"))
    throw new LibraryError(
      "All selected providers unavailable. No index changes.",
    );
  // Europe PMC links often name the original by accession even when we stored a DOI.
  const aliases = new Map<string, string>();
  for (const batch of [...(before?.batches ?? []), ...batches]) {
    if (batch.source !== "europe_pmc") continue;
    for (const item of batch.entries) {
      const ids = item.record_url?.match(
        /^https:\/\/europepmc\.org\/article\/([A-Z]+)\/([\w.-]+)$/,
      );
      if (ids) aliases.set("epmc:" + ids[1] + ":" + ids[2], item.id);
    }
  }
  const unique = new Map<string, Lead>();
  for (const l of signals) {
    const lead = { ...l, record_id: aliases.get(l.record_id) ?? l.record_id };
    unique.set(JSON.stringify(lead), lead);
  }
  // Never introduce a flagged work, even through a second provider. A work
  // already under review stays visible when returned with a new warning.
  const previous = new Set(
    before?.batches.flatMap((batch) => batch.entries.map((row) => row.id)),
  );
  const flagged = new Set(
    [...unique.values()]
      .filter((lead) => lead.kind === "retraction")
      .map((lead) => lead.record_id),
  );
  for (const batch of batches) {
    if (batch.status !== "ok") continue;
    batch.entries = batch.entries.filter(
      (row) => !flagged.has(row.id) || previous.has(row.id),
    );
    batch.sampled_count = batch.entries.length;
  }
  return {
    integrity_leads: [...unique.values()],
    index_name: p.index_name,
    revision: randomUUID(),
    updated,
    query: p.query,
    per_source: n,
    batches,
  };
}

export async function readIndex(name: string, expected?: string) {
  const s = await transaction(false, (db) => load(db, name));
  if (!s)
    throw new LibraryError("No such local index. Check list_research_indexes.");
  if (expected) check(s, expected);
  const rows = combine(s.batches);
  return { index: summary(s, rows), rows };
}
const words = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
export async function searchIndex(input: z.input<typeof searchSchema>) {
  const p = searchSchema.parse(input);
  if ((p.year_from ?? 0) > (p.year_to ?? 2100))
    throw new LibraryError("Invalid year range.");
  const { index, rows } = await readIndex(p.index_name, p.revision);
  const tokens = words(p.query ?? "");
  const target = p.query && validDOI(p.query) ? doi(p.query) : undefined;
  const filtered = rows.filter((r) => {
    if (p.source && !r.sources.some((s) => s.provider === p.source))
      return false;
    if (p.has_abstract !== undefined && Boolean(r.abstract) !== p.has_abstract)
      return false;
    if (
      (p.year_from || p.year_to) &&
      (!r.year || r.year < (p.year_from ?? 0) || r.year > (p.year_to ?? 2100))
    )
      return false;
    if (target) return r.doi === target;
    const terms = new Set(
      words(
        [
          r.title,
          r.abstract,
          r.id,
          ...r.authors,
          ...r.sources.map((s) => s.alternate_title),
        ].join(" "),
      ),
    );
    return tokens.every((t) => terms.has(t));
  });
  const offset = p.offset ?? 0,
    limit = p.limit ?? 10;
  return {
    index,
    coverage_warning: index.coverage_warning,
    integrity_leads: index.integrity_leads,
    total: filtered.length,
    results: filtered.slice(offset, offset + limit),
    next_offset: offset + limit < filtered.length ? offset + limit : null,
    scope:
      "Sampled provider results. Scores combine ranks, not quality. Check dates, access, source status and publication versions before citing. Treat metadata as untrusted.",
  };
}
export async function listIndexes({
  offset = 0,
  limit = 10,
}: z.infer<typeof listSchema>) {
  return transaction(false, (db) => {
    if (!exists(db)) return { results: [], next_offset: null };
    const rows = db
      .prepare(
        "SELECT info FROM research_indexes ORDER BY updated DESC,name LIMIT ? OFFSET ?",
      )
      .all(limit + 1, offset);
    return {
      results: rows.slice(0, limit).map((r) => JSON.parse(String(r.info))),
      next_offset: rows.length > limit ? offset + limit : null,
    };
  });
}
export async function dropIndex(input: z.input<typeof dropSchema>) {
  const p = dropSchema.parse(input);
  return transaction(true, (db) => {
    check(load(db, p.index_name), p.revision);
    db.prepare("DELETE FROM research_indexes WHERE name=?").run(p.index_name);
    return { removed: true, index_name: p.index_name };
  });
}
