# P5.2 • Hybrid research search

Research handoff before implementation, base 226ab24. The owner is hub_research. Recipients are the architecture lead, hub_implementation and hub_qa. Each brief states its evidence, scope, recommendation and acceptance check. No code, model weights or external corpora are imported by this investigation.

## Why try a second ranking method?

On our [previous evaluation](BENCHMARK-RESULTS.md), 106 of 300 SciFact queries missed every judged paper at rank three. BM25 missed 97. At ten, the numbers were 69 and 68. The paired nDCG interval included zero. These counts leave a crucial question open. Do the methods miss the **same** queries? Compare paired wins and losses before recommending a default. The [current search](mcp-server/src/semantic.ts) already combines lexical overlap, latent topics, term coverage and phrase matches. Shared vocabulary can make its errors correlated with BM25.

## H01 • Stable ranking with inspectable evidence

[Cormack, Clarke and Buettcher](https://lintool.github.io/robust04-analysis-papers/p758-cormack.pdf) describe reciprocal rank fusion. [Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) explains candidate windows. [Bruch et al.](https://arxiv.org/abs/2210.11934) found sensitivity to fusion parameters. A [practitioner report](https://www.reddit.com/r/Rag/comments/1pd7tao/i_rewrote_hybrid_search_four_times_heres_what/) describes problems mixing BM25 and similarity scores on different scales. This is a design lead from one deployment.

Keep legacy search available. Add equal votes of `1 / (60 + rank)` for each list containing the work. Use one-based ranks, zero for missing results and one vote per stable ID per list. Apply eligibility filters before component cutoffs and use a fixed candidate depth independent of the displayed page size. Break ties deterministically. Return component ranks and matched terms so researchers can inspect why a paper appeared. A fusion score has no probability interpretation.

Test repeated IDs, titles shared by different papers, ranking ties, missing candidates, identical prefixes at different limits and queries without any known terms. Keep the original benchmark intact. Evaluate the frozen candidate on all 300 queries including misses, report top-three and top-ten metrics and timings, and avoid tuning against those outcomes.

## H02 • Reuse patterns within the local boundary

| Source | Transferable idea | Constraint and check |
| --- | --- | --- |
| [Lucene BM25Similarity](https://github.com/apache/lucene/blob/main/lucene/core/src/java/org/apache/lucene/search/similarities/BM25Similarity.java) | Start with saturation 1.2 and length normalization 0.75. Use the same title and abstract inputs as our [reference scorer](mcp-server/tests/scifact.mjs). | Independent implementation. Compare hand-calculated results, empty documents and repeated terms. Tokenizers differ between systems. |
| [BM25S](https://github.com/xhluca/bm25s) | Precompute term postings for repeated queries. Measure index construction separately from search. | MIT project. Retain local TypeScript execution. Avoid a Python runtime requirement for MCP clients. |
| [LangChain ensemble retriever](https://github.com/langchain-ai/langchain/blob/master/libs/langchain/langchain_classic/retrievers/ensemble.py) | Explicit identity key in rank fusion. Use the Hub's existing IDs from [multisource](mcp-server/src/multisource.ts). | Preserve attribution, truncation warnings and integrity leads. Never merge unrelated papers by title. Test revision changes and absence of network calls. |

Cache the immutable bundled snapshot. Avoid keeping private named indexes in a shared unversioned cache. BM25 alone is a useful fast path if it skips constructing the latent basis. Time that case independently. A combined search still pays the cost of both retrievers.

## H03 • English scientific terminology

English terminology varies within and across fields. [PubMed Search Details](https://pubmed.ncbi.nlm.nih.gov/help/) lets readers inspect the extra terms contributed by automatic mapping. [Schwartz and Hearst](https://pubmed.ncbi.nlm.nih.gov/12603049/) describe finding abbreviation definitions in a document. [Research on resolving abbreviations in MEDLINE](https://pubmed.ncbi.nlm.nih.gov/16037121/) shows why context matters when the same letters have multiple senses. These studies concern biomedical text. Accuracy in other disciplines needs separate evidence.

Retain the original query and let the caller supply a short list of English alternatives. Examples include “precipitation” alongside “rainfall” and “root mean square error” alongside “RMSE”. Show the alternatives used and the terms matched. Avoid a global replacement dictionary. Precipitation also includes snow, and an abbreviation such as “IR” can refer to infrared or information retrieval. A match on one word of an expanded phrase offers limited evidence.

Compare the original search with explicit expansion on frozen questions. Include articles using only the long form, articles using only the abbreviation, wrong-sense distractors, repeated terms and unknown terms. Report both gained and lost relevant papers. The [current tokenizer](mcp-server/src/semantic.ts) drops isolated numbers and single-character terms. Keep exact DOI lookup available.

## Next experiments in priority order

1. Measure complementary misses, especially rare names and methods, then expose the rank differences to reviewers. Count relevant papers lost as well as recovered.
2. Collect consented, public, independently judged development queries grouped by paper family. Compare calibrated score fusion against the fixed rank method on a separate holdout.
3. Evaluate tokenization of hyphenated scientific terms, exact identifiers and numeric units. Preserve the legacy tokenizer for baseline comparability.
4. Assess negation separately on cited passages, including the [known omission failure](BENCHMARK-RESULTS.md). Retrieving a paper does not establish agreement with a claim.
