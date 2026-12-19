# Guided research workflows

Ask your MCP client to use the **research_coach** prompt with a short request such as “Help me go from a topic to a presentation.” For a predictable start, call **plan_research_workflow** with a goal. Use the request field for a short English description when you are unsure. An explicit goal takes precedence.

The planner recommends one action at a time. It never runs the next tool, opens a library, saves a draft or sends a query. Your client may send inputs or results to its provider. Keep private details out of the request. Existing individual tools remain available.

## Pick a goal

| Goal | Start here when you want to… | Where the plan ends |
| --- | --- | --- |
| project | Go from an interest to a presentation | Rehearse and revise |
| thesis | Narrow a topic and compare methods | Review chapters and dates |
| review | Survey the bundled literature | Interpret apparent gaps |
| assignment | Organize a written argument | Recheck attribution and conflicts |
| presentation | Build a timed talk | Rehearse with a timer |
| evidence | Trace a claim to a passage | Check the original trace |
| viva | Practise an oral defence | Reveal evidence after attempting an answer |
| flashcards | Make study cards | Check sources and duplicates |
| citations | Format journal references | Inspect metadata and style |

These are curated workflows for a subset of tools. Citation formatting cannot verify a publication. The English rules can miss paraphrases or interpret a topic as an intent. Use a goal if the suggestion is wrong. For ambiguous or unsupported requests expect clarification. You can always stop or choose an individual tool instead.

## Walk through a project

```json
{"goal":"project","detail":"full"}
```

1. Explore titles and choose a feasible question. Compare methods and confirm the scope with your supervisor. Use [thesis planning](P56-GUIDE.md) for the proposal and schedule.
2. Search the bundled catalog. Inspect the original sources and select claims. Keep quotations in their original language. Map each claim and check contrary passages.
3. Build a [presentation](P55-GUIDE.md) and retain the original section traces. Recheck claims and sources after changes. Resolve gaps and then rehearse.

The default compact response keeps the next action, its inputs, what to carry forward and the safety scope. Full detail adds the ordered steps. A step with a null tool belongs to a person. The named tool at any other step still needs its own input arguments. The planner supplies instructions, not executable commands.

## Resume, pause and revise

After exploring and choosing a direction, pass the confirmed IDs in order.

```json
{"goal":"project","completed":["project.explore","project.choose"]}
```

The next step is project.frame. Keep this small checkpoint and any original evidence separately in your approved workspace. The server cannot recover lost checkpoints. It verifies step order but cannot verify that you actually did the work.

| Status | How to respond |
| --- | --- |
| ready | Read next.inputs and next.handoff. Append next.id only once the step is done. |
| clarify | Ask which goal fits. Avoid guessing between competing goals. |
| blocked | Stop. Inspect pending and resolve the obstacle before resuming. |
| complete | Review your work. Completion does not certify the evidence. |

For example, if a passage contradicts a claim, pause at inspection.

```json
{"goal":"evidence","completed":["evidence.map"],"blocked":true}
```

After editing the claim, call with `{"goal":"evidence","completed":[]}` to map it again. For longer plans, drop the earliest affected step and everything after it. If nothing changed, remove blocked and keep the same IDs. Skipped, duplicated and cross-goal IDs are rejected. A new call without completed starts at the beginning.

See the [research report](P57-RESEARCH.md) and [evaluation results](P57-RESULTS.md).
