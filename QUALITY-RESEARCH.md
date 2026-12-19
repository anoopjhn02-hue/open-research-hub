# Research quality assessment · design brief

**Decision.** Build a local, evidence-linked appraisal workflow. Help a reviewer find relevant passages, identify unanswered questions and explain disagreements. Keep reporting completeness, study design, bias, reproducibility and external verification separate. A high citation count or accessible repository cannot settle whether an individual finding is credible.

## Research scope

This is a targeted feasibility review for the Open Research Hub codebase at d0fe818. I checked the ChatGPT plugin directory for research papers, citations and Zotero, read public guidance, sampled project source files and looked for concrete problems in researcher forums. The web searches included risk-of-bias tool selection, systematic review full-text screening, duplicate handling and independent review. The source links below are inspection paths on moving branches. Recheck and pin a revision before reuse. No outside code, model weights, plugin installation, user data or forum posts were imported. Directory descriptions describe advertised capabilities. They do not establish API access, validation or free use.

## Q01 · Method selection and extension strategy

[Cochrane chapter 7](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-07) explains why composite quality scales can mix unrelated concepts. [Chapter 8](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-08) situates trial assessments at the level of a result. Apply those lessons by asking for the design and intended outcome. Preserve uncertainty. A methods keyword can appear inside a negation or describe someone else's study. Missing text cannot establish misconduct, an omitted procedure or high bias.

| Candidate | Useful capability | Decision and integration boundary |
| --- | --- | --- |
| [Zotero Desktop](https://www.zotero.org/support/dev/web_api/v3/local_api) and Zotero plugin | Library search, reference selection and citation export | Reuse the existing read-only connector. Associate appraisal records with identifiers. Do not copy a private library into a hosted tool. |
| [Scite extension](https://scite.ai/extension-install) | Read how another paper discusses a reference | Optional human cross-check. Pair citation context with our existing reference and quote checks. Keep this separate from the paper's methods. |
| [Better BibTeX](https://retorque.re/zotero-better-bibtex/) | Portable citation keys | Future export adapter. Keep the DOI or source ID alongside a changeable display key. |
| [ChatGPT plugin directory](https://chatgpt.com/plugins) listings for Undermind, Consensus, Wiley Scholar Gateway, Sider Scholar, Liner and SciSpace | Discovery, navigation, comparison, collections and citation grounding | Offer an optional handoff via a public DOI and an explicit question. Test access and data terms before supporting a connector. Do not assume the host can invoke one plugin from another. |
| [STROBE](https://www.equator-network.org/reporting-guidelines/strobe/) and [PRISMA](https://www.prisma-statement.org/prisma-2020-checklist) | Design-specific reporting prompts | Provide links and original prompts. Do not reproduce a checklist or claim formal compliance. |

The least costly route is to combine functionality at the identifier and evidence level. [Existing full text](mcp-server/src/fulltext.ts) can supply section and paragraph locations for available PMC bodies. [Citation verification](mcp-server/src/citation.ts) and [reproducibility checks](mcp-server/src/reproducibility.ts) answer different questions. Keep the default path independent of new accounts and services. Make network retrieval explicit. Text supplied to an AI client can still be visible to its provider.

## Q02 · Problems researchers describe

These are individual experiences. They describe plausible failure modes and cannot estimate how common they are.

| Public evidence | Product response | Acceptance test |
| --- | --- | --- |
| [A social science doctoral researcher](https://www.reddit.com/r/PhD/comments/1sm4osn/how_do_you_manage_fulltext_screening_in_a/) described facing about 170 full texts after screening about 1,200 records. | Put unresolved questions and evidence locations first. Keep screening eligibility separate from appraisal. | An abstract-only record cannot appear as a completed full-text assessment. |
| [AskAcademia](https://www.reddit.com/r/AskAcademia/comments/bpxdet) shows uncertainty about applying a trial tool to a qualitative review. [AskStatistics](https://www.reddit.com/r/AskStatistics/comments/1tq2twy/what_risk_of_bias_assessment_tool_do_i_use/) discusses nonrandomized single-arm studies and disagreement. | Allow an unspecified design, route borderline designs to human selection and record the target result. | A single-arm study must not silently default to randomized trial criteria. A disagreement remains visible. |
| [Zotero Forums](https://forums.zotero.org/discussion/62199/finding-duplicates-within-collection/) describes overlapping records across eight databases. | Reuse index identity and provenance. Treat separate articles on one underlying study as candidates for manual grouping. | Same DOI across providers retains sources. A similar title alone cannot merge two appraisals. |

## Q03 · Code-level repository mining

See the [broader repository discovery appendix](QUALITY-CANDIDATES.tsv) for additional candidates beyond the eight paths inspected below.

The following are implementation patterns, not dependencies. License labels are project declarations or source headers. A future direct integration needs a separate review of versions, notices and dependencies.

| Inspected path | License evidence | Pattern to adapt independently |
| --- | --- | --- |
| [robvis traffic lights](https://github.com/mcguinlu/robvis/blob/main/R/rob_traffic_light.R) | [MIT](https://github.com/mcguinlu/robvis/blob/main/DESCRIPTION) | Dispatch by appraisal framework. Render domain judgments with text labels as well as colour. |
| [ASReview project API](https://github.com/asreview/asreview/blob/main/asreview/project/api.py) | [Apache-2.0](https://github.com/asreview/asreview/blob/main/pyproject.toml) | Separate project configuration, database and error state. Keep screening rank outside appraisal. |
| [metagear abstract screener](https://github.com/cran/metagear/blob/master/R/abstract_screener.R) | [GPL-2 or later](https://github.com/cran/metagear/blob/master/DESCRIPTION) | Assign records to individual reviewers and support returning to unresolved work. |
| [revtools duplicate finder](https://github.com/cran/revtools/blob/master/R/find_duplicates.R) | [GPL-3](https://github.com/cran/revtools/blob/master/DESCRIPTION) | Preserve matching criteria and distinguish exact matching from fuzzy suggestions. |
| [CoLRev deduplication](https://github.com/CoLRev-Environment/colrev/blob/main/colrev/ops/dedupe.py) | [MIT](https://github.com/CoLRev-Environment/colrev/blob/main/pyproject.toml) | Keep source-aware merging a separate operation with reviewable decisions. |
| [Zotero duplicate groups](https://github.com/zotero/zotero/blob/main/chrome/content/zotero/xpcom/duplicates.js) | AGPL-3 or later in file header | Keep groups of candidate duplicates reviewable. Avoid destructive merging from the appraisal tool. |
| [Better BibTeX key manager](https://github.com/retorquere/zotero-better-bibtex/blob/master/content/key-manager.ts) | [ISC](https://github.com/retorquere/zotero-better-bibtex/blob/master/package.json) | Separate display keys from persistent record identity. |
| [RobotReviewer evidence annotations](https://github.com/ijmarshall/robotreviewer/blob/master/robotreviewer/robots/bias_robot.py) | Reuse terms unverified | Its annotations retain position and context. Reimplement passage pointers locally. Defer classifier adoption pending calibration, scope and licensing checks. |

## Q04 · Delivery plan and reviewer workflow

1. **First release.** Identify a record, design and result. Make evidence scope visible. Separate observed passages from questions requiring human judgment. Return enough location information to recheck each cue. If no evidence is available, give the reviewer a next action.
2. **Independent appraisal.** Give two reviewers the same source version, outcome, design and criteria. Each records a judgment, reason and locator before opening the other's decisions. Compare only compatible records by domain. Show missing responses separately from conflicting ones. Having two software agents read the same paper is not independent human peer review.
3. **Reconciliation.** Present both reasons side by side. A human checks the original passage and records a resolution or requests a third reviewer. Preserve originals. Do not average answers or automatically select a winner. Explicitly defer true blinded collaboration until access controls are designed.
4. **Living review integration.** On a changed source, retain the old appraisal with its source version and request rechecking. Keep prior decisions off a revised text until a human confirms applicability. Later expose a text-first evidence matrix in Review Studio via explicit redacted export.
5. **Validation gate.** Test negative statements, incomplete abstracts, duplicate identifiers, mixed designs, missing reviewer decisions, disagreement and stale versions. Before suggesting automated judgments, assemble licensed validation examples across disciplines with independent human assessments. Measure false reassurances, missed evidence, locator accuracy and time saved separately by design. No validation benchmark is claimed.

The lead owns the final interface. The report describes the intended workflow, including future steps. Consult [README](README.md) for shipped functionality.

## Integration decisions and community contribution queue

| Candidate | First interoperability test | Stop condition |
| --- | --- | --- |
| Elicit and Consensus | Compare extraction columns on the same public DOI with our local criterion, passage and uncertainty fields. The [directory](https://chatgpt.com/plugins) advertises extraction workflows. | Do not send private notes or depend on paid features. Defer if exports lack locators. |
| Scite and SciSpace | Ask for a citation context for a public DOI, then verify against the source. | Never convert citation counts or citation sentiment into study validity. |
| Zotero and Better BibTeX | Link by normalized DOI and compare citation keys after library edits. | Require confirmation for ambiguous records. Do not add write access. |
| ASReview and CoLRev | Prototype a small versioned, user-selected identifier exchange before integration. | Reject mismatched study versions. Preserve independent judgments. |

**Potential upstream contributions.** First publish synthetic, license-clear test cases for ambiguous selection, duplicate IDs and conflicting judgments. Compare import behavior locally. If reproducible behavior gaps remain, prepare minimal issue drafts for the appropriate maintainers. No upstream issue or pull request has been sent. A separate validation study should include non-English reporting and independent reviewers before extending the keyword rules.

See [implementation decisions](QUALITY-PLAN.md), the [structured brief log](quality-briefs.jsonl) and [current tool guide](README.md#research-quality-assessment).
