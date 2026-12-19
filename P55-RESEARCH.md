# P5.5 · Research presentation and assignment workspace

Pre-implementation research for the architecture lead, implementation and QA, based on d746ed4. Recommendations describe intended behavior. They are separate from release test results.

## Why extend the existing tools?

The [student brief](mcp-server/src/study.ts) already finds a candidate passage for each claim, checks its trace and groups sources. The [PowerPoint renderer](mcp-server/src/deck.ts) already adds a cover, claim slides, speaker notes, review checklist and reference pages. The [local exporter](mcp-server/src/student-export.ts) writes Markdown or PowerPoint. The missing step is helping a student decide what goes where, which sources need checking and how to spend limited time or words.

A [student discussion about PowerPoint citations](https://www.reddit.com/r/WGU/comments/1qh7h91/citations_in_a_powerpoint/) illustrates uncertainty about which slides need attribution and whether every resource belongs in the final list. This is a design clue from one community, with no estimate of prevalence. [University at Buffalo guidance](https://research.lib.buffalo.edu/ARC404/Citing) connects slide citations to their sources and calls out visual attribution. A local source key helps students navigate. A course may require a different style or additional credits.

## Scope and decisions

Effort estimates cover one engineer familiar with this codebase and targeted fixtures. They exclude classroom testing and cross-application rendering checks.

| Capability | Recommendation and evidence | Risk and acceptance test | Effort |
| --- | --- | --- | --- |
| Research-to-PPT outline | Go. Use a proposed assertion per content slide and ask what evidence would illustrate it. [Garner and colleagues](https://writing.engr.psu.edu/Garner_et_al_2016.pdf) studied presenter understanding in a technical learning task. Transfer to other disciplines needs testing. | Preserve input order and retain unresolved claims as questions to check. Test one and many claims. | 2–4 h |
| Assignment structure | Go. Allocate a word target across introduction, evidence, objections and conclusion. [Harvard's writing guidance](https://writingcenter.fas.harvard.edu/counterargument) treats plausible objections as part of developing an argument. | Rubrics differ. Use editable planning prompts and avoid inventing findings. Check integer totals with uneven budgets. | 3–5 h |
| Slide evidence mapping | Go. Preserve stable claim, trace and source identifiers. Include an explicit gap when no match exists. [Occidental College](https://libguides.oxy.edu/citation_styles/presentations) recommends visible slide citations and spoken credit. | The cover shifts physical slide numbers by one. Check a repeated source, missing evidence, distinct locators and grouped references. | 2–4 h |
| Academic integrity review | Go for local review flags. Decline plagiarism or AI verdicts. Even [Turnitin explains](https://guides.turnitin.com/hc/en-us/articles/34400565079053-Turnitin-and-plagiarism) that similarity alone cannot establish plagiarism. | A matched quotation can contradict the claim. Preserve numeric and negation warnings. Inspect missing attribution and unresolved gaps. Never infer a pass from an empty warning list. | 3–5 h |
| Speaker notes and practice | Go for timed prompts and follow-up questions. [Northern Illinois University](https://www.niu.edu/presentations/rehearse/index.shtml) recommends budgeting time by point and rehearsing aloud. | Budgets are estimates. State which slides count, verify the seconds sum and keep source cues separate from student reasoning. Defer microphone recording. | 2–4 h |

## Alternatives and delivery

Reuse [PptxGenJS slide notes](https://github.com/gitbrent/PptxGenJS/blob/master/src/slide.ts) through the existing dependency. The [reveal.js notes plugin](https://github.com/hakimel/reveal.js/blob/master/plugin/notes/plugin.js) and [speaker view](https://revealjs.com/speaker-view/) offer a useful separation of visible content and rehearsal cues. A second rendering engine and local web server would add maintenance for an MCP planning task. Adopt the separation without copying code or adding a plugin. Avoid hosted slide generation because it can expose private passages and requires a new provider.

1. Reuse the [existing input and provenance checks](mcp-server/src/trace-input.ts). Preserve the original study language and existing tool behavior. Use a read-only local planning response. No new database, account, or per-call model cost is needed.
2. Keep each evidence link inspectable and require students to consult the original context. The current brief selects one top candidate and can miss competing evidence. Ask for counterexamples and review additional sources before presenting.
3. Test offline with fictional passages, markup, contradictory numbers, gaps and repeated sources. Check bounded inputs and exact totals. Warn users that exported speaker notes can include complete evidence traces and travel with a shared deck. A connected client may transmit the returned text to its own provider.
4. Pilot with consenting students. Ask them to locate a source from a slide, challenge a claim, revise the outline against their rubric and rehearse against the clock. Record missed contradictions and timing overruns without collecting private manuscripts. Defer grading, persistent project storage and live delivery analysis until this workflow is evaluated.
