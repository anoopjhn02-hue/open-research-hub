# P5.2 search results · 0.14.0

[Research](HYBRID-RESEARCH.md) · [Protocol](HYBRID-PROTOCOL.md) · [Aggregate run](mcp-server/src/hybrid-result.json) · [Implementation](mcp-server/src/hybrid.ts)

## Which search mode should I try?

Use hybrid for a first pass with ten results. It found a judged paper for **237 of 300** questions in the [BEIR SciFact test set](https://github.com/beir-cellar/beir/wiki/Datasets-available). BM25 did so for 232 and semantic for 231. For a quick look at three papers, BM25 had the fewest misses and the shortest run time here. Search ranking cannot establish whether a paper supports or contradicts a claim.

| Mode | Depth | No judged hit | Macro recall | MRR | nDCG |
| --- | ---: | ---: | ---: | ---: | ---: |
| bm25 | 3 | 97 | 0.660000 | 0.603333 | 0.612341 |
| bm25 | 10 | 68 | 0.751611 | 0.619540 | 0.646913 |
| semantic | 3 | 106 | 0.626944 | 0.580000 | 0.584101 |
| semantic | 10 | 69 | 0.751778 | 0.602206 | 0.632408 |
| hybrid | 3 | 100 | 0.650278 | 0.604444 | 0.609109 |
| hybrid | 10 | 63 | 0.768278 | 0.626545 | 0.654474 |

The difference in mean nDCG@10 for hybrid minus semantic was +0.022066 with paired 95% interval [0.009311, 0.035839]. Against BM25 it was +0.007561 with interval [−0.005676, 0.020928]. The latter includes zero. Both comparisons use 10,000 paired query resamples with seed 42. This is one previously inspected English split with incomplete judgments and possible dependence between queries. Do not extrapolate to other subjects or languages.

### What might the combined list miss?

The two component lists both found evidence for 222 questions. BM25 alone found it for 10 more and semantic alone for nine. Both missed 59. After the initial experiment we added an optional second look at disagreements without changing the scoring method. For each query the runner verified that the extra set exactly equals the union of both top tens minus the hybrid top ten. This exposed a judged hit for **five** of the 63 questions missed by hybrid, at a cost of 1,510 extra candidates across 300 questions. That is 5.03 more papers per question on average. This exploratory result uses a larger reading budget. It is excluded from every top-ten metric above.

### Cost and reproduction

On one Windows x64 machine with Node 24.19.0, BM25 took 770 ms for setup and 842 ms for 300 queries, semantic took 7,950 and 4,143 ms, and hybrid with alternatives took 7,600 and 4,258 ms. Each mode uses a separate index and one warm-up query counted in setup. Times exclude MCP transport and vary with hardware and load. Bundled indexes are cached in memory. Explicitly selected local indexes are loaded anew to respect revisions and privacy.

Follow the [archive instructions and data terms](BENCHMARK-RESULTS.md#reproduce), then run from the repository root.

```sh
npm --prefix mcp-server ci
npm --prefix mcp-server run build
npm --prefix mcp-server test
python scripts/scifact.py /path/to/scifact.zip --hybrid
```

The public run uses 5,183 papers and 339 positive judgments. No test labels enter the ranker. The two single modes matched their reference top-ten IDs on every query. The semantic reference uses the same LSA implementation. The BM25 reference scores postings independently. Two runs gave identical retrieval metrics with and without the alternatives view. The raw archive stays outside Git. Read the stored run via `get_benchmark_report` under `hybrid_study`. The original P5.1 numbers remain at the top level.

### Regression review

The interface, examples and synthetic fixtures are in English. Titles, abstracts and citations retain their original language. The client handles explanations. Fixture 1.1.0 revises synthetic hydrology record g3 and the corresponding ret-10 and screen-7 queries. Their expected IDs and all ranking and screening outcomes stayed unchanged. The fixture and corpus fingerprints changed. The original fixture is available at base 226ab24.

The separate appraisal check now recognizes nearby omission terms. Only cue-14 changed outcome, raising observed negation detection from 5/6 to 6/6 on this small set. The earlier retrieval miss ret-1 remains in the legacy regression suite. Neither the cue check nor the search scores certify scientific quality.
