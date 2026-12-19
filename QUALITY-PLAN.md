# Research quality assessment · implementation decision

**Decision.** Keep the first release independent of hosted scoring services. Ship original questions for six study designs, local passage matching and an explicit two-reviewer comparison. Make the selected result and the evidence locator part of the review record. Do not assign a numerical credibility score. The [research report](QUALITY-RESEARCH.md) covers integrations and [repository inventory](QUALITY-CANDIDATES.tsv) records the broader search.

## Evidence and priorities

| Observation | Product response | Acceptance gate |
| --- | --- | --- |
| [Cochrane chapter 7](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-07) discusses the limits of summary scales. [Chapter 8](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-08) focuses trial appraisal on a specific result. | Separate method, reporting and reviewer decisions. Require a named outcome for saved appraisals. | Different outcomes or rubric versions cannot silently compare. |
| The [STROBE statement](https://www.strobe-statement.org/) distinguishes reporting guidance from a quality instrument. [AMSTAR 2](https://www.amstar.ca/Amstar-2.php) cautions against overall scores. | Use study-specific review questions. A located phrase is only a cue. | Empty, negative and second-hand statements never yield a pass. |
| [A student describes a single-arm study](https://www.reddit.com/r/AskStatistics/comments/1tq2twy/what_risk_of_bias_assessment_tool_do_i_use/) that does not fit the original appraisal method. | Require explicit design selection. Offer a general checklist and an unclear response. | Unsupported study types must never silently become randomized trials. |
| The [NeurIPS checklist](https://neurips.cc/public/guides/PaperChecklist) and [SRQR](https://equator-network.org/reporting-guidelines/srqr/) cover different research practices. | ML questions cover evaluation and reproducibility. Qualitative work needs sampling, reflexivity and interpretive support. | Test distinct questions across all supported designs. |
| Partners may disagree despite reading the same source. | Save a reason and locator with each judgment. Compare independent entries side by side. | Flag disagreements, incomplete coverage and uncertainty. Leave adjudication to people. |

These examples motivate design choices. They do not estimate prevalence or validate automated appraisal. Our prompts are educational aids, not reproductions of licensed questionnaires or certified RoB 2, AMSTAR 2 or GRADE assessments.

## Repository discovery and code review

The GitHub connector searched nine phrases, requesting up to 50 repositories per phrase with the public qualifier. The [TSV](QUALITY-CANDIDATES.tsv) contains 381 unique public, non-archived repository names after case-insensitive deduplication. Search terms are listed per result. This is a discovery queue with false positives. Public visibility does not establish an open-source license, security or relevance. Only separately cited projects were examined in detail. Targeted searches outside the queue supplemented it.

Two additional code references illustrate the integration boundary. [revtools duplicate handling](https://github.com/mjwestgate/revtools/blob/master/R/find_duplicates.R) makes the match strategy explicit. Use exact work identifiers for reviewer comparison, with no automatic fuzzy merges. [synthesisr import](https://github.com/mjwestgate/synthesisr/blob/main/R/read_refs.R) separates per-file parsing from collection processing. Keep a future RIS or BibTeX adapter separate from reviewer logic. Both [revtools](https://github.com/mjwestgate/revtools/blob/master/DESCRIPTION) and [synthesisr](https://github.com/mjwestgate/synthesisr/blob/main/DESCRIPTION) declare GPL-3. Reimplement behavior independently and avoid copying their code into this MIT project.

## Delivery order

1. **This release.** Research hands each decision to architecture, implementation and QA. Add versioned checklists and evidence locations. Read pasted text offline or find an open PMC body with explicit network opt-in. No PDF upload, personal-library crawl or third-party model call.
2. **This release.** Store reviewer-authored observations locally on explicit request. Compare judgments on matching study, outcome, design and rubric. Include focused disagreement and missing-evidence tests. Run disposable-database tests, live read-only provider checks, release audit and fresh install.
3. **Next.** Validate on a licensed sample with two independent reviewers per design. Measure the proportion of relevant passages retrieved, misleading cues, time saved and unresolved disagreements. Publish error examples. Do not advertise accuracy before this study.
4. **Later.** Pilot opt-in imports from citation managers and reviewer exports. Evaluate hosted integrations separately for access, pricing, retention, scope and provider terms. Keep the offline path independent. Add matching study IDs to living-review pages only after validating version identity and review permissions.

No hosted plugin is required for the initial release. API availability, installed status and permission to redistribute source code are separate decisions.
