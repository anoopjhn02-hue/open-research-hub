# Plan a thesis with a supervisor

Start with the MCP prompt `thesis_planning` and a topic. Or ask your client to run the following three tools one at a time. The Hub works offline. Your client may send text to its provider. Use public examples when trying the workflow.

## 1. Find a narrower direction

Call `explore_research_topics` with a query, an optional domain and a limit of 1–10 papers (default 10).

```json
{"query":"student learning","domain":"social-sciences","limit":10}
```

Read papers and directions together. Each suggested term occurs in at least two distinct returned titles whose records have lexical overlap with the query. The title or the available abstract can supply that overlap. Inspect paper_ids and try the suggested query. Topic-only matches remain visible for exploration. Some generic words and simple English plural variants are suppressed in suggestions. With one paper there can be no repeated term.

A direction such as mathematics can help narrow the subject. It does not establish an unmet need or prove a finding. If there are no directions, broaden the search, change a term or use hybrid_search with explicit synonyms. Verify full sources and check other databases before proposing novelty.

## 2. Frame a question and compare methods

Suppose that after speaking to your supervisor you choose feedback in online courses. This fictional choice is independent of the search results. Call `frame_research_question`.

```json
{"topic":"written feedback","unit":"first-year students","context":"online writing courses","aim":"explore"}
```

- Use explore for themes or describe for patterns.
- For compare, supply a distinct comparator such as final-year students. Omit comparator for other aims.
- For associate, supply a distinct outcome such as revision frequency. An association alone cannot show causation.

Review each method's fit, data requirements, skills and limitations. Interviews might reveal experiences but require access. A review relies on available studies and their definitions. For mixed methods, explain how the two kinds of evidence would inform one another. Choose a feasible design with your supervisor. Edit the question before proceeding.

## 3. Plan a proposal and work backwards

Pass the [example input](examples/thesis-project.json) to `plan_thesis_project`.

```json
{
  "question": "What themes emerge when examining written feedback for first-year students in online writing courses?",
  "method": "review",
  "objectives": [
    "Compare how the selected studies define written feedback.",
    "Document which student perspectives are missing from the available evidence."
  ],
  "weeks": 12,
  "deadline": "2028-02-29",
  "word_count": 8000
}
```

Choose qualitative, quantitative, mixed or review. Provide 1–5 distinct objectives and 6–104 whole weeks. The optional deadline is the last included day. Omit it for relative weeks. The optional word_count is 1,000–100,000 words excluding references and appendices.

The example spans 8 December 2027 through 29 February 2028. It reserves the final four weeks for a draft, feedback, revision and submission. These are consecutive seven-day blocks without holiday adjustments. If permissions are pending, pause affected work and revise the schedule.

| Chapter | Example target |
| --- | ---: |
| Introduction | 800 |
| Literature and context | 1,600 |
| Methods | 1,600 |
| Evidence synthesis | 2,000 |
| Discussion | 1,600 |
| Conclusion | 400 |

The returned markdown is an editable plan. Copy it into a private document if desired. Adapt the six chapters to your handbook. Objective IDs reflect input order. Each chapter initially lists all objectives for review. Remove irrelevant links and record what evidence would answer each objective. The tool neither saves drafts nor writes to a calendar.

## Before your next supervision meeting

Bring a rejected method and your reason, an access contingency and one source that could challenge your approach. Use map_claim_evidence and check_workspace_evidence only when you have claims and source text. Resolve missing evidence before using the [presentation workspace](P55-GUIDE.md). See the [research review](P56-RESEARCH.md) for the rationale and limits.
