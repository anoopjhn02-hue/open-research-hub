# Research validation · 0.12.0

[Research brief](BENCHMARK-RESEARCH.md) · [Prespecified protocol](BENCHMARK-PROTOCOL.md) · [Aggregate data](mcp-server/src/scifact-result.json) · [Case results](mcp-server/src/benchmark-baseline.json)

## External retrieval

The current index recovered at least one judged paper for 231 of 300 questions in its first ten results. The local BM25 reference did so for 232. Searching beyond three results helped both. A user who stops at three would miss all judged papers for 106 Hub questions.

| Method | Cutoff | Macro recall | MRR | nDCG | Questions without a judged hit |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hub | 3 | 0.626944 | 0.580000 | 0.584101 | 106 |
| BM25 | 3 | 0.660000 | 0.603333 | 0.612341 | 97 |
| Hub | 10 | 0.751778 | 0.602206 | 0.632408 | 69 |
| BM25 | 10 | 0.751611 | 0.619540 | 0.646913 | 68 |

Recall averages the fraction of each question's judged papers recovered. MRR rewards an early first hit. Binary nDCG discounts later hits against the ideal ranking. The paired Hub minus BM25 difference in nDCG@10 was −0.014505. The 95% query bootstrap interval [−0.035602, 0.006547] includes zero. There is no clear winner on that measure. Related questions can reduce effective sample size.

On one Windows x64 run with Node 24.19.0, Hub took 6,511 ms to build and 6,181 ms for all searches. BM25 took 404 and 481 ms respectively. Hub constructs additional result fields. This single run includes runtime overhead and excludes MCP transport. Keep the ranker unchanged. Evaluate a BM25 candidate on separate development data and profile end-to-end latency before considering a switch.

### Reproduce

From the checkout root with Node 22.13+ and Python 3, run the following commands. Download the [original BEIR SciFact archive](https://public.ukp.informatik.tu-darmstadt.de/thakur/BEIR/datasets/scifact.zip) outside the repository. The runner verifies SHA-256 and uses 5,183 documents, 300 English test queries and 339 positive pairs. No text or labels from the download are bundled. Credit to [Wadden et al.](https://github.com/allenai/scifact) and the [BEIR authors](https://github.com/beir-cellar/beir). See the [data terms](https://github.com/allenai/scifact/blob/master/LICENSE.md).

```sh
npm --prefix mcp-server ci
npm --prefix mcp-server run build
python scripts/scifact.py /path/to/scifact.zip
npm --prefix mcp-server run benchmark -- --details
```

The MCP tool `get_benchmark_report` returns the recorded run. Only the Python command reruns the external evaluation. Compare metrics separately from timings. Reproduce on the 0.12.0 source to avoid later changes.

## Offline regression coverage

The QA agent prepared synthetic labels before running the search, screening and cue functions. The integration lead supplied the citation examples. These are software checks without independent human adjudication.

| Task | Frozen observation | Limit |
| --- | --- | --- |
| Search over 24 records | 12 judged questions, recall@3 0.9583, MRR@3 1, nDCG@3 0.9678, 2/2 unrelated queries returned nothing | ret-1 missed c2. Precision@3 was 20/36 with only 21 relevant slots possible. |
| Screening | 10 sets, 15 true inclusions and 225 true exclusions, zero observed errors | Small rule-based cases with many negatives |
| English appraisal cues | 12/12 positive and 6/6 negative, correct paragraph in 12/12 positives | Only 5/6 negations flagged. Check cue-14 manually for omitted validation. |
| Citation metadata | 8/8 expected statuses including missing fields and provider failure | Fixed normalized inputs bypass HTTP and registry parsing |
| Quotations | 5/5 paragraph or absence decisions | Exact matching with normalized whitespace cannot establish claim support |

Run `run_research_benchmark` with `{"include_cases":true}` for each expected and observed case. Baseline equality includes both known errors. CI checks all cases and fingerprints through npm test. A change, even an improvement, requires review. Inspect the detailed diff, document the reason, version changed fixtures and have QA review before replacing the baseline with the full output of computeReport(). Rerun the external split when retrieval changes. Keep development questions separate.

Future work should measure Malayalam and other languages with independent reviewers, resolve ambiguous judgments and cover multiple subjects. No results here validate model-generated answers, live providers, personal data workflows or the entire tool collection.
