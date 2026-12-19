# P5.1 evaluation protocol

This plan defines the first measurement before running the suites. The main question is how often the Hub retrieves evidence that has already been judged relevant. Other suites measure narrower software behavior. Scores from different tasks must remain separate.

## Primary experiment

Evaluate the existing semantic search implementation from base 2e93e74 with its default dimensionality and tokenizer. Run the full [BEIR SciFact test split](https://github.com/beir-cellar/beir/wiki/Datasets-available) with 5,183 documents, 300 judged queries and 339 positive query–document pairs. Keep all test queries, including those with zero results. Use title and the first 1,200 abstract characters to approximate the snapshot text limit. No test-label tuning or rewriting of queries. Report macro Recall@10, reciprocal rank at 10 and binary nDCG@10, plus a top-three view. Compute paired differences against a local BM25 reference with the same tokens, corpus and cutoff, unboosted title plus excerpt, distinct query terms and [Lucene's default parameters](https://lucene.apache.org/core/9_12_3/core/org/apache/lucene/search/similarities/BM25Similarity.html). This is a local reference implementation. Do not compare these numbers directly to published leaderboard runs.

Show query count, missed queries, build and retrieval time, and a seeded paired bootstrap interval for the mean difference in nDCG@10. Timing is descriptive and hardware dependent. Unjudged documents receive zero gain. A missing annotation is not proof of irrelevance. Relevance includes evidence contradicting a claim. This evaluation addresses scientific evidence retrieval, not factual entailment, clinical performance or cross-language coverage.

Only aggregate results and reproduction instructions are published. The [SciFact license](https://github.com/allenai/scifact/blob/master/LICENSE.md) distinguishes annotations from abstracts. The test archive stays outside Git. Reproducibility checks require the expected archive digest, counts and valid label references.

## Release guardrails

- **Retrieval.** Independent QA prepares synthetic labels before running the ranker. Report macro ranking metrics at 3. Empty relevance sets measure abstention separately.
- **Review screening.** Compare complete included ID sets to predetermined labels. Count false exclusions and inclusions, even beyond the first output page.
- **Appraisal.** Check English cue presence, missing evidence, locators and negation. A cue cannot validate a scientific judgment.
- **Citation checks.** Compare supplied fields with fixed registry data and test exact quotation retrieval. Keep provider failures separate from missing identifiers. Never infer claim support.
- **Regression control.** Store the first output as a reference, including errors. Fail CI on unreviewed differences in deterministic results, changed fixtures or broken invariants. Updating the reference requires reviewing per-case changes. Rerun public evaluation when retrieval logic changes. Keep full-dataset timing outside ordinary CI.

Each suite needs explicit denominators and failure cases. No single accuracy figure will be assigned to the whole MCP server. The quality of human judgments, client-generated prose, changing public APIs and research coverage beyond these samples remain unmeasured.
