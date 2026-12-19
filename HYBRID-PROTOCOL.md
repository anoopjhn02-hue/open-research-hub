# P5.2 · Hybrid search protocol

Base 226ab24. The lead owns MCP registration, offline evaluation, documentation, performance and appraisal cue checks. Implementation owns hybrid.ts. QA owns independent tests. DevOps checks the final diff. No schema or refresh changes.

## Decision before evaluation

Add one read-only offline tool, hybrid_search. Preserve semantic_search, saved-index exact search and review inclusion rules. Use the bundled corpus unless index_name is explicit. Pass revision to reject stale saved snapshots. Carry through provider coverage warnings, partial status and integrity leads. Do not cache private data. Domain filters apply to the bundled corpus only. No model downloads.

- Query 1–240 characters, up to five optional aliases of 1–80 characters each. Combine terms before ranking. A client may supply synonyms or expand an abbreviation. Say when none of the query words are known.
- Use mode hybrid by default within this new tool. Offer bm25 and semantic separately. BM25 uses the same normalized words, unboosted title and abstract, distinct query terms, k1=1.2 and b=0.75. Reuse the current TF-IDF and LSA ranker. Do not build LSA when only BM25 is requested.
- Deduplicate stable IDs. Apply domain before candidate cutoff. In hybrid mode take up to 50 candidates per method before pagination. Sum 1/(60 + one-based rank) for each method listing the document. Missing ranks contribute zero. Break ties by stable ID. No post hoc weighting. Explain matched terms, rank contributions and topic-only matches. Return 8 results by default, at most 25, offset from 0. Keep URLs and DOI where available.
- Precompute normalized title strings to remove redundant per-query work. Preserve the original semantic baseline. Flag explicit omissions in English appraisal passages separately from retrieval. Update the frozen output only for verified changes, without modifying the input labels.

## Acceptance

Use [the existing evaluation protocol](BENCHMARK-PROTOCOL.md) with identical input fields, the complete archive, the same split and no label-driven tuning. Compare production hybrid, BM25 and semantic modes with the independent BM25 implementation. Report macro Recall, MRR and nDCG at 3 and 10, missed questions, timings and paired 95% bootstrap intervals for hybrid minus each comparator at 10. Also compare per-query top tens with the previous reference implementation where available. This is a repeatedly observed English test split. Do not choose parameters or claim general superiority based on it.

Require deterministic synthetic checks including Unicode normalization, explicit aliases, zero matches, bounded input and pagination, isolated revision-aware search and zero provider requests. Verify the shipped package in a fresh client before updating examples. Later investigate independently held-out evaluation before changing defaults.
