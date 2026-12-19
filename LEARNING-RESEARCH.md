# P5.4 · Student research tools

Pre-implementation evaluation against 5f14062. From hub_research to the architecture lead, hub_implementation and hub_qa. These recommendations require a lead decision. Estimated effort is for one engineer familiar with the repository, including focused tests. It excludes classroom trials, visual redesign and release verification.

| Proposed tool | Scope and recommendation | Estimated effort | Main risk |
| --- | --- | --- | --- |
| Viva preparation | Go for oral practice grounded in a student's own claims and passages | 3–5 hours | Revealing an answer too early or simulating an examiner's verdict |
| Research flashcards | Go for source-linked practice and optional Anki text export | 4–7 hours | Memorizing an unsupported statement or overwriting existing notes |
| Citation styles | Go for a bounded offline formatter with explicit metadata checks | 6–12 hours for a CSL integration, 3–5 for narrowly labeled drafts | Mistaking polished formatting for verified metadata |

All three belong beside the existing [student brief](mcp-server/src/study.ts). Reuse the [input selection](mcp-server/src/trace-input.ts) and [trace verification](mcp-server/src/trace.ts) rather than adding another search service. The first two need only bounded in-memory processing. Citation formatting may add a runtime dependency and three style assets. No hosted model, new database, account, background worker or paid API is required. The MCP client sees the supplied material. Keep excerpts and local attachment identifiers out of public examples.

## L01 · How can a student practise a viva?

[UCL's viva guidance](https://www.ucl.ac.uk/study/doctoral-school/regulations/essential-procedures-and-policies/preparing-your-viva) describes explaining decisions, interpreting results, placing the work in context and discussing limitations. It also points to variation across departments. A [retrieval-practice experiment](https://pubmed.ncbi.nlm.nih.gov/16507066/) found better delayed recall from testing than repeated study of prose. That evidence motivates recall before hints. It does not establish a benefit from this particular tool.

**Decision.** Offer a question-first mock viva. Ask why the student chose a method, what observation bears on a claim, what alternative explanation fits and how they would address one limitation. Let the client present one prompt at a time. Keep answer cues separate. A gap becomes a request for evidence. When a passage contains a negation or different figure, ask the student to reconcile it. Avoid marks, predicted pass rates and invented model answers.

**Acceptance.** A student can practise without seeing the quotation first. A revealed cue points to the exact source location and trace. Missing evidence and hazards remain visible. A weak answer cannot modify a stored appraisal.

## L02 · What belongs on a flashcard?

[Karpicke and Roediger](https://pubmed.ncbi.nlm.nih.gov/18276894/) tested the importance of repeated retrieval. Build one focused recall task per card. Put the exact candidate passage, locator and a self-check on the reverse. Keep unlinked claims in a separate research queue. Avoid presenting an unverified claim as the answer. Preserve the publication language and keep instructions in English.

[Anki's import manual](https://docs.ankiweb.net/importing/text-files.html) specifies UTF-8, delimiter handling and duplicate matching. [Users report unwanted updates](https://forums.ankiweb.net/t/import-files-disable-automatic-updates-duplicates/43405) when questions share a first field. This is an example of a failure mode, not a frequency estimate.

**Decision.** Export plain text TSV for a Basic note type with an explicit tab separator and HTML disabled. Make the front unique with a deterministic short key and tell users to preview duplicate handling. Preserve structured quotes independently of spreadsheet-safe exported text. Do not assign custom Anki GUIDs. Leave scheduling to the student's existing study app.

**Acceptance.** Test two equal prompts from different sources, repeat export, embedded newlines, tabs, quotes, spreadsheet formulas and a hostile HTML fragment. A parser round trip is useful but cannot substitute for testing a live Anki import.

## L03 · Can formatted citations be trusted?

The [CSL specification](https://docs.citationstyles.org/en/stable/specification.html) separates structured metadata and presentation. Inspect [Citation.js](https://github.com/citation-js/citation-js) and its [CSL package](https://github.com/citation-js/citation-js/tree/master/packages/plugin-csl) as a JavaScript integration option. Its MIT license does not cover all processor and style assets. Review the [citeproc-js repository](https://github.com/zotero/citeproc-js) separately. The CSL repository supplies [APA](https://github.com/citation-style-language/styles/blob/master/apa.csl), [IEEE](https://github.com/citation-style-language/styles/blob/master/ieee.csl) and [MLA](https://github.com/citation-style-language/styles/blob/master/modern-language-association.csl) definitions. The inspected APA, IEEE and [US English locale](https://github.com/citation-style-language/locales/blob/master/locales-en-US.xml) files carry CC BY-SA 3.0 notices. Before redistribution, pin versions, inspect each rights declaration and preserve attribution and applicable licenses independently of the Hub's MIT license.

**Decision.** Prefer an established offline processor with an allowlist of styles. If redistribution or fidelity cannot be resolved, ship explicit article drafts with narrow coverage and a metadata checklist. Expose missing fields and preserve organizational authors. Never split a person's display name by guessing the surname, infer a publisher from a DOI or invent dates and page numbers. Use citation order for IEEE numbering. [Zotero's guidance](https://www.zotero.org/support/kb/sentence_casing) and a [community example](https://forums.zotero.org/discussion/72574/title-capitalization-in-apa-style) illustrate the impact of title casing. Preserve technical names and ask the student to review capitals and required edition.

**Acceptance.** Compare independent examples for each style. Include repeated citations, ordering, missing date, corporate author, compound surname, article number, DOI URL normalization and sensitive source text. Reject arbitrary style URLs and scripts. Test without network access. Formatting is separate from [registry checks](mcp-server/src/citation.ts) and does not establish publication validity.

## Pilot after release

Use a fictional class project with a supported observation, a contradictory passage and a missing source. Ask students to defend a design decision, find the conflicting sentence and correct a flawed reference. Measure unresolved evidence, accidental duplicate imports and metadata corrections. Obtain consent before collecting any feedback. Reconsider automatic scoring or scheduling only after observing a concrete need.

## Lead decision

Proceed with delayed viva hints, traceable two-field cards and local plain-text journal citations. Reuse existing evidence matches and keep human review for contradictions. Defer grading, scheduling and rich document editing until evaluated with students.

Add an optional planning role (1–2 hours estimated) for original illustration briefs and accessible text. Keep the README layout unchanged while tools evolve. Allow a small developer-only routing adapter (1–3 hours estimated) for fixed public QA prompts. External provider availability, cost and rate limits make routing unsuitable as a runtime dependency. Keep the core agents available when routing fails.
