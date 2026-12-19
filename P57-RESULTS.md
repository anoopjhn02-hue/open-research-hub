# Student workflow evaluation v1

Version 0.19.0 uses the [original synthetic cases](mcp-server/src/workflow-eval.ts) and a separate [MCP client exercise](mcp-server/tests/researcher-smoke.mjs). Run evaluate_research_workflows with {} for totals or {"include_cases":true} for case IDs, expectations, observations and failures. No account, personal library or model is needed.

| Scenario family | Passed | Total |
| --- | ---: | ---: |
| Explicit goals | 9 | 9 |
| English requests with one intended goal | 8 | 8 |
| Ambiguous, negative, unclear and unsupported inputs | 4 | 4 |
| Resume, blocked and terminal states | 4 | 4 |
| Invalid progress rejected | 3 | 3 |
| All | 28 | 28 |

Expected goals, step IDs and key tool order are defined separately from the planner. A successful case checks the intended state and next step, compact versus full parity except for the step list, and size reduction for plans. Three invalid checkpoints must fail in both modes and are excluded from byte comparisons. Unexpected errors count as failures. Treat these as regression examples. They are small, public, English and developed alongside the tool. They cannot estimate performance on unseen requests.

## Response size

Across 25 paired JSON responses including clarification, compact data totaled 11,468 bytes versus 43,413 for full data. The aggregate reduction was 73.6%, computed as one minus the ratio of totals. Each object was serialized with JSON.stringify and measured in UTF-8. This excludes MCP envelopes, duplicated text, tool definitions, the client conversation and downstream responses. Adding tools can increase discovery overhead. No tokenizer, latency, model cost or learning outcome was measured.

## Separate integration checks

The client compares suggested tool names with the server inventory for all nine goals. A scripted 13-step project calls the local tools, simulates human choices, pauses on negation in a fictional passage, revises the claim, repeats mapping and checks the trace carried into the presentation. The test explicitly retains a negation warning even after the wording matches. Practice and approval are simulated checkpoints. The router does not perform the student's work.

Run npm run build, npm test and node tests/connect.mjs in mcp-server. The [state transition tests](mcp-server/tests/workflow.test.ts) cover every prefix of every plan, including pause and restart. A future classroom pilot requires consent and independent tasks. See the [study proposal](P57-RESEARCH.md).
