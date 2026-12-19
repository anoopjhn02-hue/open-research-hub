import { readFile } from "node:fs/promises";
import { domains } from "./clients.js";
const stop = new Set("a an the is am are was were be been of and in on to by with or at that this those it we their its more from through into for study studies research paper how what why which where as our do does can using new based analysis results".split(" "));
export function words(text) {
    return (text
        .normalize("NFKC")
        .toLowerCase()
        .match(/\p{L}[\p{L}\p{M}\p{N}]*/gu) ?? []).filter((w) => w.length > 1 && !stop.has(w));
}
function scale(v) {
    let sum = 0;
    for (const x of v)
        sum += x * x;
    if (sum < 1e-20)
        return false;
    const norm = Math.sqrt(sum);
    for (let i = 0; i < v.length; i++)
        v[i] /= norm;
    return true;
}
function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++)
        s += a[i] * b[i];
    return s;
}
function project(matrix, v) {
    const out = new Float64Array(matrix.length);
    for (let i = 0; i < matrix.length; i++)
        for (const [j, w] of matrix[i])
            out[i] += v[j] * w;
    return out;
}
// Orthogonal iteration on X X^T, without materializing the dense Gram matrix.
// X has one normalized, title-weighted TF-IDF row per document.
function basis(matrix, width, rank) {
    let state = 42;
    let cols = Array.from({ length: rank }, () => Float64Array.from(matrix, () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296 - 0.5;
    }));
    const tmp = new Float64Array(width);
    for (let step = 0; step < 7; step++) {
        const next = [];
        for (const col of cols) {
            tmp.fill(0);
            for (let i = 0; i < matrix.length; i++)
                for (const [j, w] of matrix[i])
                    tmp[j] += w * col[i];
            const v = project(matrix, tmp);
            for (const q of next) {
                const a = dot(q, v);
                for (let i = 0; i < v.length; i++)
                    v[i] -= a * q[i];
            }
            if (scale(v))
                next.push(v);
        }
        cols = next;
    }
    return cols;
}
export function createIndex(papers, dimensions = 40) {
    const titles = papers.map((p) => " " + words(p.title).join(" ") + " ");
    const dict = new Map(), df = [];
    const counts = papers.map((p) => {
        const tf = new Map();
        for (const [text, boost] of [
            [p.title, 3],
            [p.abstract, 1],
        ]) {
            for (const word of words(text)) {
                let id = dict.get(word);
                if (id === undefined) {
                    id = dict.size;
                    dict.set(word, id);
                    df.push(0);
                }
                tf.set(id, (tf.get(id) ?? 0) + boost);
            }
        }
        for (const id of tf.keys())
            df[id]++;
        return tf;
    });
    const idf = df.map((f) => Math.log((papers.length + 1) / (f + 1)) + 1);
    const rows = counts.map((tf) => {
        const row = Array.from(tf, ([id, n]) => [
            id,
            (1 + Math.log(n)) * idf[id],
        ]);
        const norm = Math.sqrt(row.reduce((s, [, v]) => s + v * v, 0)) || 1;
        for (const entry of row)
            entry[1] /= norm;
        return row;
    });
    const cols = basis(rows, dict.size, Math.min(dimensions, Math.max(1, Math.floor(papers.length / 2))));
    const coords = rows.map((_, i) => Float64Array.from(cols, (col) => col[i]));
    const norms = coords.map((v) => Math.sqrt(dot(v, v)));
    return function search({ query, domain, limit = 8, }) {
        const q = new Float64Array(dict.size), known = [], unknown = [];
        for (const word of new Set(words(query))) {
            const id = dict.get(word);
            if (id === undefined)
                unknown.push(word);
            else {
                known.push(word);
                q[id] = idf[id];
            }
        }
        scale(q);
        const literal = project(rows, q);
        // Project Xq onto the retained document subspace. The normalized row of U
        // and U^T Xq use the same coordinates. Exact overlap anchors rare terms.
        const latent = Float64Array.from(cols, (c) => dot(c, literal));
        const valid = scale(latent);
        const phrase = words(query).join(" ");
        const weight = known.reduce((n, w) => n + idf[dict.get(w)], 0) || 1;
        const hits = [];
        for (let i = 0; i < papers.length; i++) {
            const p = papers[i];
            if (domain && p.domain !== domain)
                continue;
            const similarity = valid && norms[i] > 1e-8 ? dot(coords[i], latent) / norms[i] : 0;
            if (literal[i] === 0 && similarity < 0.58)
                continue;
            const matched = known.filter((w) => counts[i].has(dict.get(w)));
            const coverage = matched.reduce((n, w) => n + idf[dict.get(w)], 0) / weight;
            const title = titles[i];
            const phraseMatch = known.length > 0 && title.includes(" " + phrase + " ");
            const score = 0.46 * literal[i] +
                0.3 * Math.max(0, similarity) +
                0.14 * coverage +
                (phraseMatch ? 0.1 : 0);
            hits.push({
                title_phrase: phraseMatch,
                id: p.id,
                title: p.title,
                domain: p.domain,
                doi: p.doi,
                source: p.open_access_url || p.landing_url,
                score: +score.toFixed(5),
                matched_terms: matched,
                match: matched.length ? "term_overlap" : "topic_only",
                abstract_available: Boolean(p.abstract),
            });
        }
        hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        return {
            method: "TF-IDF + latent semantic analysis",
            documents: papers.length,
            dimensions: cols.length,
            known_terms: known,
            unknown_terms: unknown,
            results: hits.slice(0, limit),
            scope: "Bundled titles and available abstracts only. Scores rank results within this query and are not probabilities. Topic-only matches are exploratory.",
        };
    };
}
let cache;
export async function bundledPapers() {
    const groups = await Promise.all(Object.keys(domains).map(async (domain) => JSON.parse(await readFile(new URL("../../docs/topics/" + domain + "/latest.json", import.meta.url), "utf8"))));
    return groups.flat();
}
export async function semanticSearch(input) {
    cache ??= bundledPapers()
        .then(createIndex)
        .catch((err) => {
        cache = undefined;
        throw err;
    });
    return (await cache)(input);
}
