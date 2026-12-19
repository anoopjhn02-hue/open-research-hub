import { z } from "zod";
import { domains } from "./clients.js";
import { indexName, readIndex } from "./multisource.js";
import { LibraryError } from "./personal.js";
import { bundledPapers, createIndex, words } from "./semantic.js";
export const hybridSchema = z.object({
    query: z.string().trim().min(1).max(240),
    aliases: z.array(z.string().trim().min(1).max(80)).max(5).optional(),
    mode: z.enum(["hybrid", "bm25", "semantic"]).optional(),
    include_alternatives: z
        .boolean()
        .optional()
        .describe("In hybrid mode, show papers ranked in the top ten by either component but outside the hybrid top ten, independent of pagination."),
    domain: z.enum(Object.keys(domains)).optional(),
    limit: z.number().int().min(1).max(25).optional(),
    offset: z.number().int().nonnegative().optional(),
    index_name: indexName.optional(),
    revision: z.uuid().optional(),
});
const depth = 50;
const constant = 60;
// Fold the static BM25 length normalization and term counts into the postings.
function lexical(docs) {
    const postings = new Map();
    const lengths = new Map();
    let total = 0;
    for (const doc of docs) {
        const terms = words(doc.title + " " + doc.abstract);
        lengths.set(doc.id, terms.length);
        total += terms.length;
        const tf = new Map();
        for (const term of terms)
            tf.set(term, (tf.get(term) ?? 0) + 1);
        for (const [term, count] of tf) {
            const list = postings.get(term) ?? [];
            list.push({ id: doc.id, weight: count });
            postings.set(term, list);
        }
    }
    const avg = total / docs.length || 1, k = 1.2, b = 0.75;
    for (const list of postings.values()) {
        const idf = Math.log(1 + (docs.length - list.length + 0.5) / (list.length + 0.5));
        for (const p of list) {
            const n = p.weight;
            p.weight =
                (idf * n * (k + 1)) /
                    (n + k * (1 - b + (b * lengths.get(p.id)) / avg));
        }
    }
    return postings;
}
function excerpt(abstract, known) {
    const text = abstract;
    for (const m of text.matchAll(/\p{L}[\p{L}\p{M}\p{N}]*/gu)) {
        if (!known.has(m[0].normalize("NFKC").toLowerCase()))
            continue;
        const start = Math.max(0, m.index - 80);
        return text.slice(start, start + 260);
    }
}
export function createHybrid(papers) {
    const byId = new Map();
    for (const p of papers)
        if (!byId.has(p.id))
            byId.set(p.id, { ...p, abstract: p.abstract ?? "" });
    const docs = [...byId.values()];
    const postings = lexical(docs);
    let semantic;
    function bm25(terms, domain) {
        const scores = new Map();
        for (const term of terms) {
            for (const { id, weight } of postings.get(term) ?? []) {
                if (domain && byId.get(id).domain !== domain)
                    continue;
                scores.set(id, (scores.get(id) ?? 0) + weight);
            }
        }
        return [...scores]
            .map(([id, score]) => ({ id, score }))
            .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    }
    return function search({ query, aliases = [], mode = "hybrid", include_alternatives = false, domain, limit = 8, offset = 0, }) {
        if (include_alternatives && mode !== "hybrid")
            throw new LibraryError("Alternatives require hybrid mode.");
        const expanded = [query, ...aliases].join(" ");
        const terms = [...new Set(words(expanded))];
        const known_terms = terms.filter((t) => postings.has(t));
        const unknown_terms = terms.filter((t) => !postings.has(t));
        const known = new Set(known_terms);
        const take = mode === "hybrid" ? depth : docs.length;
        const ranks = new Map();
        function vote(hits, field) {
            for (const [i, hit] of hits.entries()) {
                const row = ranks.get(hit.id) ?? {
                    id: hit.id,
                    score: 0,
                    bm25_rank: null,
                    semantic_rank: null,
                };
                row[field] = i + 1;
                row.score += mode === "hybrid" ? 1 / (constant + i + 1) : hit.score;
                ranks.set(hit.id, row);
            }
        }
        if (known.size) {
            if (mode !== "semantic")
                vote(bm25(known_terms, domain).slice(0, take), "bm25_rank");
            if (mode !== "bm25") {
                semantic ??= createIndex(docs);
                vote(semantic({ query: expanded, domain, limit: take }).results, "semantic_rank");
            }
        }
        const ranked = [...ranks.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        const alternatives = include_alternatives
            ? ranked.flatMap(({ id, bm25_rank, semantic_rank }, i) => {
                if (i < 10 ||
                    Math.min(bm25_rank ?? Infinity, semantic_rank ?? Infinity) > 10)
                    return [];
                const paper = byId.get(id);
                return [
                    {
                        id,
                        title: paper.title,
                        source: paper.open_access_url || paper.landing_url,
                        bm25_rank,
                        semantic_rank,
                        hybrid_rank: i + 1,
                    },
                ];
            })
            : undefined;
        const results = ranked.slice(offset, offset + limit).map((r) => {
            const p = byId.get(r.id);
            const tokens = new Set(words(p.title + " " + p.abstract));
            const matched_terms = known_terms.filter((t) => tokens.has(t));
            return {
                ...r,
                title: p.title,
                domain: p.domain,
                doi: p.doi,
                source: p.open_access_url || p.landing_url,
                abstract_available: Boolean(p.abstract),
                abstract_excerpt: excerpt(p.abstract, known),
                matched_terms,
                match: matched_terms.length ? "term_overlap" : "topic_only",
            };
        });
        return {
            mode,
            aliases,
            known_terms,
            unknown_terms,
            documents: docs.length,
            total: ranked.length,
            results,
            alternatives,
            next_offset: offset + limit < ranked.length ? offset + limit : null,
            fusion: mode === "hybrid"
                ? { method: "RRF", rank_constant: constant, depth_per_method: depth }
                : undefined,
            warning: known.size
                ? undefined
                : "No searchable terms recognized in this corpus. Try specific terms or explicit synonyms.",
            scope: "Offline titles and available abstracts. Scores rank candidates within this query only. Hybrid scores sum 1/(60 + rank) for each non-null rank. Topic-only matches are exploratory. Verify untrusted excerpts at the source.",
        };
    };
}
let cached;
export async function hybridSearch(input) {
    const { index_name, revision, ...params } = hybridSchema.parse(input);
    if (!index_name) {
        if (revision)
            throw new LibraryError("Specify index_name with revision.");
        cached ??= bundledPapers()
            .then(createHybrid)
            .catch((err) => {
            cached = undefined;
            throw err;
        });
        return (await cached)(params);
    }
    if (params.domain)
        throw new LibraryError("Domain filtering applies only to bundled papers.");
    const { index, rows } = await readIndex(index_name, revision);
    const sources = new Map(rows.map((r) => [r.id, r]));
    const docs = rows.map((r) => ({
        id: r.id,
        title: r.title,
        authors: r.authors,
        doi: r.doi ?? "",
        abstract: r.abstract ?? "",
        domain: "saved",
        landing_url: r.url,
        open_access_url: "",
        published_date: String(r.year ?? ""),
        source: "saved",
        venue: "",
        license: null,
        cited_by_count: null,
        arxiv_url: undefined,
        reference_urls: undefined,
    }));
    const report = createHybrid(docs)(params);
    return {
        ...report,
        index,
        coverage_warning: index.coverage_warning,
        integrity_leads: index.integrity_leads,
        results: report.results.map((hit) => {
            const row = sources.get(hit.id);
            return {
                ...hit,
                year: row.year,
                sources: row.sources,
                abstract_source: row.abstract_source,
            };
        }),
    };
}
