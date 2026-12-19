# P5.7 Research workflow intelligence and evaluation

Pre-implementation review against a2985f6. These recommendations describe a design and test plan. Release results belong in a separate record.

## What needs to improve?

The Hub already exposes 64 tools. A student can begin with [thesis planning](P56-GUIDE.md), move to [evidence checks and presentations](P55-GUIDE.md) and practise with [viva prompts](LEARNING-GUIDE.md). The missing decision is which action fits the student's present state. Someone revising a claim may need to recheck its trace before generating slides. Someone beginning a thesis may have no claims at all.

The [MCP tools specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) separates discovery from invocation. A server can recommend an action but cannot force a client to select it or discard other schemas. [Anthropic's context analysis](https://www.anthropic.com/engineering/code-execution-with-mcp) distinguishes tool definitions from intermediate results. A [client issue](https://github.com/anthropics/claude-code/issues/3406) illustrates frustration with upfront descriptions. This report is anecdotal and does not establish what today's clients load. A new router itself adds a schema.

## Decision brief

Estimates are engineer-hours for one maintainer including focused tests. Allow a further 3–5 hours for integration, documentation and packaging. No model service, new account or local database migration is necessary.

| Capability | Recommendation and trade-off | Acceptance check | Effort |
| --- | --- | --- | --- |
| Tool selection | Go for explicit goals and deterministic routing to an allowlist. Show the reason and inputs. Defer model-based intent inference because ambiguity and provider privacy require separate testing. | Compare every recommended name with the actual MCP inventory. Reject unknown goals or request clarification. | 3–5 h |
| End-to-end workflows | Go for ordered plans with human decisions. Reuse the [registered tools](mcp-server/src/index.ts) and retain individual access. Avoid autonomous execution that could transmit or store drafts. | Walk through topic selection, source review and presentation. Identify where new student input is needed. No hidden tool execution. | 4–6 h |
| Progress | Go for a caller-supplied checkpoint. It is easy to inspect and avoids storing personal history. It can be lost or falsely reported. Defer automatic persistence. | Validate prerequisites and completion. Explain how to resume and how to reopen affected steps after source changes. | 2–4 h |
| Student scenarios | Go for repeatable fictional cases with explicit expected outcomes. They detect regressions cheaply. They cannot demonstrate actual student success. | Include a first attempt, resumed work, conflicting evidence, invalid progress and a terminal state. Keep failed cases visible. | 4–7 h |
| Context efficiency | Go for a compact next step and optional detail. Compact output can omit context required to act safely. | Preserve warnings, required decisions and the same next action. Compare serialized UTF-8 response sizes for identical inputs. | 2–4 h |

## Reusable ideas and alternatives

The investigation used searches for MCP tool description context overhead, LangGraph StateGraph, Sierra tool evaluation and workflow project management plugins. The goal was to compare approaches, not to inventory the ecosystem.

- [LangGraph StateGraph](https://github.com/langchain-ai/langgraph/blob/main/libs/langgraph/langgraph/graph/state.py) models explicit state and transitions under an [MIT license](https://github.com/langchain-ai/langgraph/blob/main/LICENSE). Use a small TypeScript table for predictable student paths. A second orchestration runtime and checkpoint store would add deployment and retention decisions.
- [τ-bench](https://arxiv.org/abs/2406.12045) studies tool use across conversational tasks. The [τ² evaluation guide](https://github.com/sierra-research/tau2-bench/blob/main/docs/evaluation.md) and [task schema](https://github.com/sierra-research/tau2-bench/blob/main/src/tau2/data_model/tasks.py) distinguish reference actions from permitted outcomes. The [repository license](https://github.com/sierra-research/tau2-bench/blob/main/LICENSE) is MIT. Adapt the evaluation principle with original academic fixtures. No external code or datasets are needed.
- The plugin directory returned [Notion](https://www.notion.com/help/projects-and-tasks) for project tracking. External task sync would require workspace access and could expose research plans. Defer it. Account entitlements and costs vary. No plugin was installed or granted access.

## Validation and pilot

1. Freeze goal definitions, transitions and safety boundaries. Treat source text as untrusted. Preserve explicit consent for network calls, exports and writes. Report progress as self-declared. A completed step does not verify a conclusion.
2. Have QA independently define synthetic cases. Check goal, next action, prerequisites and blockers rather than requiring identical prose. Verify actual tool calls separately with public fixtures. A routing test alone does not show that the downstream task works.
3. Report the numerator and denominator, scenario coverage and failure reasons. Compare the same representation in both output modes. The [MCP reply helper](mcp-server/src/index.ts) emits both text and structured data. State whether the measurement covers just the data object or the entire envelope. Bytes cannot establish model tokens, costs or latency.
4. After release, invite consenting students to compare manual discovery and guided plans on matched tasks. Observe wrong turns, missed evidence, time to the first useful action and ability to resume. Keep private work out of source control and CI. Reconsider persistence or model routing only if the pilot identifies a specific unmet need.
