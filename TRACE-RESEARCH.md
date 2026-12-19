# P5.3 • Claim mapping, evidence traceability and student work

Research handoff before implementation. Base 05f8b16. From hub_research to the architecture lead, hub_implementation and hub_qa. Each brief covers task P5.3. The links below pin four inspected repositories to specific commits. This proposal adopts design ideas only. No external code, model weights or datasets need to ship.

## H01 • Which passage should a reviewer inspect?

**Finding.** The [SciFact paper](https://arxiv.org/abs/2004.14974) separates finding papers, selecting rationale sentences and deciding the relation to a claim. The [schema](https://github.com/allenai/scifact/blob/68b98a56d93e0f9da0d2aab4e6c3294699a0f72e/doc/data.md#L16-L32) groups one or more sentences under a document ID. Its [license](https://github.com/allenai/scifact/blob/68b98a56d93e0f9da0d2aab4e6c3294699a0f72e/LICENSE.md) separates Apache 2.0 code, CC BY 4.0 annotations and ODC-By 1.0 abstracts. [PaperQA](https://arxiv.org/abs/2312.07559) works with passages. Its [context model](https://github.com/Future-House/paper-qa/blob/c692d0dfeac4a0296599f7fe21a253a58b7ac12a/src/paperqa/types.py#L238-L275) gives contexts individual identifiers and distinguishes relevance from source text. See its [Apache 2.0 license](https://github.com/Future-House/paper-qa/blob/c692d0dfeac4a0296599f7fe21a253a58b7ac12a/LICENSE).

**Decision.** Ask for one testable claim at a time within a bounded batch. Reuse the existing [hybrid ranker](mcp-server/src/hybrid.ts#L72) to shortlist original passages. Return the claim ID, passage ID, source, matching terms and locator together. Keep all unmatched claims visible. Let the reviewer decide whether evidence supports, qualifies or disputes the claim.

**Limits and acceptance.** A shared topic can hide opposite findings. A matching number can refer to another group. Test changed units, negation, repeated claims and a claim with no matching vocabulary. Never convert a rank into a truth score. Evaluate retrieval separately from human judgments.

## H02 • Can I find the same text again?

**Finding.** The [W3C Web Annotation model](https://www.w3.org/TR/annotation-model/#text-quote-selector) combines exact text with nearby context. [Text positions](https://www.w3.org/TR/annotation-model/#text-position-selector) alone can drift when content changes. [ALCE evaluation](https://github.com/princeton-nlp/ALCE/blob/246c476a4edfc564266b7346b6e29ef4861ae937/eval.py#L359-L376) checks missing and out-of-range references before testing entailment. Its [code is MIT licensed](https://github.com/princeton-nlp/ALCE/blob/246c476a4edfc564266b7346b6e29ef4861ae937/LICENSE).

**Decision.** Pair a stable source ID and location from [passage extraction](mcp-server/src/passages.ts#L44) with an exact excerpt, a fingerprint of the compared text and an explicit convention for positions. The existing [source version approach](mcp-server/src/quality.ts#L276) is a local precedent. Check the reference against the supplied source again before export. Count linked, missing and changed evidence separately. Preserve original language and distinguish supplied passages from independently retrieved ones.

**Limits and acceptance.** A matching fingerprint establishes consistency of the same input only. Anyone can supply a fabricated passage. A page label alone cannot distinguish identical lines. Exercise changed source IDs, altered quotes, duplicate text on two pages, fabricated evidence IDs and Unicode offsets. Treat embedded instructions as data. Keep private attachments and keys out of output. No provider call is needed for a local recheck.

## H03 • How should a student reuse the evidence?

**Finding.** [Students discussing presentation citations](https://www.reddit.com/r/WGU/comments/1qh7h91/citations_in_a_powerpoint/) describe confusion over slide citations and the final bibliography. This is anecdotal. Course requirements vary. [PptxGenJS speaker notes](https://github.com/gitbrent/PptxGenJS/blob/3c9ec1b687c174952166f6a34b5e87ebf69fa469/src/slide.ts#L202-L205) provide a practical future rendering target under the [MIT license](https://github.com/gitbrent/PptxGenJS/blob/3c9ec1b687c174952166f6a34b5e87ebf69fa469/LICENSE).

**Decision.** Produce an editable outline that clients can render. Each slide should have a focused point, a nearby source marker and a speaker question about the study's limits. An assignment section should separate the proposed claim, original evidence, the student's interpretation and a counterargument prompt. Reuse the same source key across sections and resolve each key in one references list. Identify absent metadata for manual completion. Keep unsupported statements on a research checklist.

**Limits and acceptance.** A Markdown slide plan is distinct from a PowerPoint file. A bibliography alone cannot establish that a particular claim was checked. Verify that every marker resolves, one paper reused twice has one bibliography entry, missing sources remain visible, and generated material avoids hidden paths, invented authors and automatic verdicts. Students must apply their instructor's citation style and AI policy.

## Suggested pilot

Compare a small public assignment and slide outline against independent human annotations. Record top-three passage recall, the fraction of citations that reopen at the correct text, unresolved claim counts and time spent checking references. Keep ambiguous examples for adjudication. Delay native slide rendering and model-based entailment until those checks are stable.
