# Research project planning and thesis assistance

P5.6 pre-implementation review against 3c265c4. These recommendations guide the lead decision. They do not report test results.

## Student problem

A [graduate student discussion](https://www.reddit.com/r/GradSchool/comments/1qe3032/struggling_with_diss_topic/) describes difficulty moving from an interest to a feasible dissertation with accessible primary sources. This individual account suggests a useful design test. Can a student narrow a topic, explain where the evidence will come from and reserve time for feedback? It gives no estimate of how widespread the problem is.

The [existing workspace](mcp-server/src/workspace.ts) organizes claims for a talk or assignment. Earlier in a project a student may have only a topic, tentative question and submission window. Let the student explore without inventing a claim or a finding. Keep planning separate from evidence verification.

## Recommendations

Estimates are engineer-hours for one maintainer familiar with the codebase, including focused fixtures. Allow a further 3–5 hours for integration, documentation, independent review and packaging. These estimates exclude classroom trials.

| Feature | Recommendation and rationale | Main risk and acceptance check | Effort |
| --- | --- | --- | --- |
| Topic discovery | Go. [National University](https://resources.nu.edu/researchprocess/preparingtosearch) describes how search results inform scope. Reuse [local hybrid retrieval](mcp-server/src/hybrid.ts#L199) and return inspectable paper identifiers with narrowing ideas. | A sparse catalog can mislead. Preserve titles, allow no matches and offer a broader search. Never infer novelty from absence. | 3–5 h |
| Question builder | Go. [George Mason University](https://writingcenter.gmu.edu/writing-resources/research-based-writing/how-to-write-a-research-question) emphasizes focus and disciplinary fit. Offer alternative question forms and prompt for the setting, population or corpus. | A template can imply causation or force a clinical framing. Test an exploratory topic without a comparator and preserve the student's wording. | 2–4 h |
| Proposal planner | Go. [Newcastle University](https://www.ncl.ac.uk/postgraduate-research/how-to-apply/research-proposal/writing-a-proposal/) connects rationale, research question, methodology and required training. Ask for scope, objectives, literature, feasible access, ethics and limitations. | Do not invent prior work, permission or a successful result. Check that unanswered decisions remain visible for supervisor review. | 3–5 h |
| Method comparison | Go for tradeoffs. [Seton Hall University](https://library.shu.edu/data-services/ResearchMethods/mixed_methods) explains why combining qualitative and quantitative data requires a rationale. Compare the question each design can answer, evidence needs, workload and blind spots. | Avoid an automatic winner. An association cannot establish causality by itself. Ask how mixed evidence will be integrated and consider a literature-based alternative where access is limited. | 3–5 h |
| Thesis chapters | Go for an editable scaffold. [Monash University](https://www.monash.edu/student-academic-success/excel-at-writing/how-to-write/thesis-chapter/thesis-structures) documents variation in thesis organization across disciplines. Give each chapter a purpose and a question to answer. | A generic sequence may conflict with a program handbook. Keep findings as prompts. Check ordering, distinct chapter purposes and exact totals if word targets are provided. | 2–4 h |
| Milestones | Go for a bounded schedule. [Princeton University](https://mcgraw.princeton.edu/undergraduates/resources/resource-library/senior-thesis-planning) recommends accounting for departmental deadlines and intermediate drafts. Reserve time for review, revision and submission. | Calendar arithmetic cannot guarantee access, approvals or timely feedback. Check minimum and uneven windows, ordered phases, no lost time and an exact endpoint. | 3–5 h |

## Integration choices

- **Retrieve locally.** The [bundled catalog](mcp-server/src/semantic.ts#L180) provides a reproducible starting point with limited coverage. A live search can expand coverage later through existing explicit search tools. Keep suggested directions distinct from retrieved records and verify original sources before making claims.
- **Separate structure from formatting.** The [thesix project](https://github.com/nyakotey/thesix) separates chapter files from institutional formatting. Borrow the organizational idea only. Its university-specific template would require a TeX toolchain and may conflict with local rules. Reuse of template files has no license clearance in this review.
- **Keep milestones readable.** The [Mermaid Gantt parser](https://github.com/mermaid-js/mermaid/blob/develop/packages/mermaid/src/diagrams/gantt/parser/gantt.jison) supports richer diagram syntax under the project's [license](https://github.com/mermaid-js/mermaid/blob/develop/LICENSE). Structured milestones and Markdown avoid adding a parser and rendering untrusted labels. Defer calendar writes, diagram plugins and automatic scheduling. No external code or assets are needed.
- **Protect drafts.** Use bounded, read-only MCP calls. No new database, credentials, account, external model or paid service is needed. The client may send the returned plan to its provider. Use fictional examples, escape Markdown, treat source text as untrusted and exclude unpublished plans from Git and CI.

## Pilot after technical verification

Try an undergraduate literature project and a fieldwork proposal with a delayed access decision. Ask students to identify a paper they would inspect, explain one rejected method, locate the approval dependency and adjust the review window. Compare missed dependencies and supervisor-requested revisions against the existing assignment outline with participant consent. Defer automated grading, originality claims and feasibility scoring.
