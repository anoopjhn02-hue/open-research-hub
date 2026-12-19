# P5.1 · Research validation and benchmarking

**Decision for Open Research Hub, base 2e93e74.** Begin with a versioned offline regression suite that exercises production functions. Keep a separate replication track for external retrieval data. Distinguish changes in the code from changes in the public paper snapshot or provider availability. This report defines the proposed measurements before implementation. Use the shipped run report for actual results.

## B01 · What to measure

The [semantic index](mcp-server/src/semantic.ts) combines literal and latent signals. A paper's rank is meaningful within a query, while its raw score has no calibrated probability interpretation. The [BEIR evaluation code](https://github.com/beir-cellar/beir/blob/main/beir/retrieval/evaluation.py) demonstrates relevance judgments and rank cutoffs. [NIST's reciprocal rank implementation](https://github.com/usnistgov/trec_eval/blob/main/m_recip_rank.c) locates the first relevant document. Use independently implemented metrics with declared cutoffs.

| Component | Fixed input and expected behavior | What remains unresolved |
| --- | --- | --- |
| Retrieval | Freeze a small corpus, questions, relevant ID sets and hard distractors. Report recall and reciprocal rank at k, per query and macro mean. Include cross-topic, phrase, paraphrase and unrelated examples. | Real user relevance, abbreviation recall and performance on future snapshots. |
| [Citation verification](mcp-server/src/citation.ts) | Replay known metadata. Check DOI identity, punctuation, wrong year, print versus online dates, missing fields and unavailable responses. Record exact expected statuses. | Matching a citation does not validate the underlying claim or peer review. |
| [Passage location](mcp-server/src/fulltext.ts) | Use known paragraphs. Check normalized whitespace, wrong section, near quotes, exact source location and negative examples. | A quotation may be accurate while its use is misleading. |
| [Quality cues](mcp-server/src/quality.ts) | Compare pre-annotated paragraph and criterion IDs. Include negation, quoted third-party work, missing methods and late passages. Test that an unknown remains explicit. | A hit is only a cue. Validating bias judgments requires a different study with independent experts. |

For each query with known positives, recall is the number of distinct relevant IDs retrieved in the first k ranks divided by the total relevant IDs. Reciprocal rank is one divided by the first relevant rank or zero on a miss. Two positives with one at rank two yield 0.5 for both measures. Use every judged query in the mean, including missing result lists. Evaluate questions with no positives separately as abstention cases. Do not double-count duplicate predictions. Reject missing corpus IDs and malformed labels. Report raw denominators and failures. Avoid a combined percentage across the four tasks.

## B02 · Data, tooling and reuse boundaries

The search covered BEIR evaluation, NIST trec_eval, SciFact evidence selection, retrieval metrics, citation registry checks, and evaluation or research plugins. Code and data terms differ.

| Candidate | Reusable idea and decision |
| --- | --- |
| [BEIR](https://github.com/beir-cellar/beir) | Use the corpus, query and qrels separation. The [code license](https://github.com/beir-cellar/beir/blob/main/LICENSE) is Apache 2.0. Check each dataset separately. Keep Python dependencies outside the Node runtime. |
| [SciFact](https://github.com/allenai/scifact) | The [paper](https://aclanthology.org/2020.emnlp-main.609/) separates document selection, rationale retrieval and claim verification. Its [license file](https://github.com/allenai/scifact/blob/master/LICENSE.md) distinguishes CC BY 4.0 annotations, ODC-By 1.0 abstracts and Apache 2.0 code. Use original examples for CI. |
| [ir_measures](https://ir-measur.es/en/latest/measures.html) and [trec_eval](https://github.com/usnistgov/trec_eval) | Use as independent reference checks on a small run file, with the same cutoff and missing-query policy. Do not vendor code without a separate license review. |
| [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) and [DataCite](https://support.datacite.org/docs/api-get-doi) | Keep live DOI checks optional. Distinguish provider outages from genuine not-found responses. Record coverage separately from offline fixture accuracy. |
| [Plugin directory](https://chatgpt.com/plugins) | Scite lists claim and citation tools, Elicit and Consensus list extraction workflows, and SciSpace lists paper reading. They can help reviewers investigate a disputed case. They cannot serve as ground truth by themselves. Pricing, access and retention vary. No installation, account or transfer of private material is needed for the proposed default suite. |

**Optional external replication.** Use the [BEIR SciFact dataset entry](https://github.com/beir-cellar/beir) or the upstream BEIR dataset table. Record download origin, archive fingerprint, split, query count, corpus size, field mapping, exclusions and exact build. Keep original IDs. Use the designated test qrels, explicitly stating whether the full split or a sample was evaluated. Feed only document titles and abstracts to the production index and only the query text to retrieval. Measure known-positive recall and reciprocal rank. Preserve negative and contradictory evidence as relevant for retrieval when labeled relevant. Publish aggregate results with attribution and keep source data outside the repo. This test cannot establish claim entailment or generalization beyond its domain.

## B03 · Real failures and validation controls

- A [BEIR issue](https://github.com/beir-cellar/beir/issues/222) reports optimistic means when the caller omits zero-hit queries. Add a two-query regression case with a perfect hit and one absent result. The mean must be 0.5.
- A [Reddit discussion](https://www.reddit.com/r/Rag/comments/1v52tgi/how_do_companies_actually_create_retrieval/) describes the work of producing reliable retrieval labels. Document inclusion criteria and retain ambiguous cases for adjudication. A [developer forum example](https://community.openai.com/t/what-weve-learned-building-rag-pipelines-that-dont-fall-apart-at-scale/1395780) calls for separate retrieval and generation checks. These are anecdotes, not prevalence estimates.
- Follow [leakage prevention guidance](https://scikit-learn.org/stable/common_pitfalls.html#data-leakage). Use different work families for development and held-out assessment. Group preprint and publication equivalents when splitting. Freeze gold labels before running the candidate. Do not use expected labels to rank, silently update baselines, or tune on the external test split. Treat repeatedly inspected public fixtures as regression checks.

## Delivery and acceptance

1. Commit deterministic original cases with IDs, independent expected labels, version and scope. Exercise actual production logic, bypassing only provider transport. Fail on unexpected network or private database access.
2. Compare per-case observations against reviewed expectations. Test a deliberate mismatch, an empty case set and an unavailable provider. Keep timing diagnostics out of deterministic checks. Record any changed fixture or baseline with a rationale and independent review.
3. Run a clean install and CI. Publish an explicit coverage table separating benchmarked behavior from ordinary unit and integration tests. No blanket accuracy claim for all 46 starting tools.
4. Later run an independent multisubject study with two reviewers, conflict resolution, held-out questions, English terminology variants and uncertainty intervals. Measure passage precision and recall against an adjudicated set before recommending automated judgments.
