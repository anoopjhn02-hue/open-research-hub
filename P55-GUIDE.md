# From a research question to a timed talk or assignment

Try the fictional [five-minute talk](examples/timed-talk.json) or [1,200-word assignment](examples/assignment.json). These examples deliberately include a survey that challenges a claim and a claim without a source.

## In an MCP client

Ask “Use plan_research_workspace for a five-minute presentation. Use my exact claims and passages. Show the physical slide numbers, reference pages and gaps. Ask me to resolve disputed evidence before we rehearse.”

Supply the example JSON as arguments. The tool accepts a title, format, 1–10 claims with unique IDs, and **either** passages (up to 60, including an empty list) **or** paper_ids (1–12 exact bundled IDs with abstracts). The first candidate is a lead. Use map_claim_evidence to compare alternatives. Preserve source language and separate quoted words from your interpretation.

| Format | Optional target | Allocation |
| --- | --- | --- |
| presentation | duration_minutes from 1 to 120, default 5 | 10% each for opening and closing, balance divided between claims |
| assignment | word_count from 100 to 20,000, default 1,000 | 10% each for introduction and conclusion, 15% for an objection, balance divided between claims |

Use whole numbers. The planner rounds reserved portions down and distributes remaining units across claims in order. References are excluded. Adapt the targets to your rubric.

## Read the evidence map

Join each plan claim_id to sections[].claim.id. Follow its trace to the original passage and its reference key to references. The Markdown content slide number counts claims only. physical_slide includes the cover. Each reference page holds four sources.

| Deck page | Task | Seconds | Evidence to inspect |
| --- | --- | ---: | --- |
| 1 | Introduce the question | 30 | Explain the comparison |
| 2 | Temperature | 80 | S1 on page 6. Check the small sample |
| 3 | Concentration | 80 | S2 on page 6. The survey says students did **not** report improvement |
| 4 | Electricity costs | 80 | No source. Find evidence or remove the claim |
| 5 | Close on limitations | 30 | Review the checklist |
| 6 | References | 0 | Verify both fictional examples before replacing them with real sources |

For the assignment, reserve 120 words for the introduction, 260 for each of three arguments, 180 for a counterargument and 120 for the conclusion. Explain why each source matters and what could change your view. Write the analysis yourself.

## Check revisions

Keep the original section traces before editing. Call check_workspace_evidence with your current claims, current passages or paper_ids and a traces array containing only the saved trace objects, at most one per current claim. Omit traces for deleted claims. Use [] if none are available. Keep IDs stable.

- A gap needs research. A changed claim needs a new mapping.
- For source_missing, passage_changed or trace_mismatch, reopen the original source and check its location, wording and metadata.
- A matched trace only establishes consistency with the supplied text. Check negation, numbers, units and missing attribution. The English negation heuristic can miss conflicts. This tool cannot determine plagiarism, verify publication authenticity or assess a grade.

## Practice and export

Use the rehearse_presentation prompt with a topic. Time yourself and report elapsed seconds after each slide. The client guides the conversation. The server keeps no session history.

From a built checkout, use new filenames. The CLI selects the workspace when the input includes a target. Without a target it preserves the original student brief.

```sh
node mcp-server/dist/index.js --student-export examples/timed-talk.json talk.pptx
node mcp-server/dist/index.js --student-export examples/timed-talk.json rehearsal.md
node mcp-server/dist/index.js --student-export examples/assignment.json outline.md
```

**Before sharing**, inspect speaker notes. They can contain full traces, quotations and source metadata. The tools are local and read-only over MCP. Your client may send results to its provider. Follow your course rules for AI assistance and source attribution.

See [research and scope](P55-RESEARCH.md) and [citation formatting](LEARNING-GUIDE.md).
