import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createIndex, words } from "../dist/semantic.js";

const { archive_sha256, documents, queries, judgments } = JSON.parse(
  readFileSync(0, "utf8"),
);
const corpus = documents.map(({ id, title, abstract }) => ({
  id,
  title,
  abstract: abstract.slice(0, 1200),
}));
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const rounded = (x) => Number(x.toFixed(6));

// Same input fields and tokenizer. No document data is published by this runner.
function bm25(docs) {
  const postings = new Map();
  const lengths = docs.map(({ title, abstract }, i) => {
    const terms = words(title + " " + abstract);
    const frequencies = new Map();
    for (const t of terms) frequencies.set(t, (frequencies.get(t) ?? 0) + 1);
    for (const [term, freq] of frequencies) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push([i, freq]);
    }
    return terms.length;
  });
  const avg = mean(lengths),
    k = 1.2,
    b = 0.75;
  return (query) => {
    const scores = new Map();
    for (const t of new Set(words(query))) {
      const entries = postings.get(t);
      if (!entries) continue;
      const idf = Math.log(
        1 + (docs.length - entries.length + 0.5) / (entries.length + 0.5),
      );
      for (const [i, n] of entries) {
        const score =
          (idf * n * (k + 1)) / (n + k * (1 - b + (b * lengths[i]) / avg));
        scores.set(i, (scores.get(i) ?? 0) + score);
      }
    }
    return [...scores]
      .map(([i, score]) => ({ id: docs[i].id, score }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, 10)
      .map((h) => h.id);
  };
}
function rank(build) {
  const start = performance.now(),
    search = build(corpus),
    ready = performance.now();
  const ranks = queries.map((q) => search(q.text));
  return {
    ranks,
    build_ms: Math.round(ready - start),
    query_ms: Math.round(performance.now() - ready),
  };
}
const hub = rank((docs) => {
  const search = createIndex(docs);
  return (query) => search({ query, limit: 10 }).results.map((r) => r.id);
});
const lexical = rank(bm25);
const weight = (i) => 1 / Math.log2(i + 2);
function evaluate(run, k) {
  const scores = queries.map(({ id }, i) => {
    const expected = new Set(judgments[id]),
      got = run.ranks[i].slice(0, k);
    assert(expected.size > 0 && new Set(got).size === got.length);
    const hits = got.flatMap((d, pos) => (expected.has(d) ? [pos] : []));
    return {
      recall: hits.length / expected.size,
      mrr: hits.length ? 1 / (hits[0] + 1) : 0,
      ndcg:
        hits.reduce((s, pos) => s + weight(pos), 0) /
        Array.from({ length: Math.min(k, expected.size) }, (_, i) =>
          weight(i),
        ).reduce((a, b) => a + b, 0),
    };
  });
  return {
    scores,
    summary: {
      missed: scores.filter((r) => !r.recall).length,
      ...Object.fromEntries(
        ["recall", "mrr", "ndcg"].map((key) => [
          key,
          rounded(mean(scores.map((row) => row[key]))),
        ]),
      ),
    },
  };
}
const delta = evaluate(hub, 10).scores.map((r) => r.ndcg);
evaluate(lexical, 10).scores.forEach((r, i) => (delta[i] -= r.ndcg));
let seed = 42;
const bootstrap = Array.from({ length: 10000 }, () => {
  let total = 0;
  for (let i = 0; i < delta.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    total += delta[Math.floor((seed / 4294967296) * delta.length)];
  }
  return total / delta.length;
}).sort((a, b) => a - b);
function summary(run) {
  return {
    at_3: evaluate(run, 3).summary,
    at_10: evaluate(run, 10).summary,
    build_ms: run.build_ms,
    query_ms: run.query_ms,
  };
}
console.log(
  JSON.stringify(
    {
      dataset: "BEIR SciFact test",
      archive_sha256,
      documents: corpus.length,
      queries: queries.length,
      positive_pairs: Object.values(judgments).flat().length,
      excerpt_chars: 1200,
      hub: summary(hub),
      bm25: summary(lexical),
      paired_ndcg_at_10: {
        hub_minus_bm25: rounded(mean(delta)),
        bootstrap_95: [rounded(bootstrap[249]), rounded(bootstrap[9749])],
        resamples: 10000,
        seed: 42,
      },
      runtime: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
      },
    },
    null,
    2,
  ),
);
