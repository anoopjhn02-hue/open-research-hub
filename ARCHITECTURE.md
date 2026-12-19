# Open Research Hub architecture and delivery plan

The primary interface is a local MCP server. A student can run the same review repeatedly, understand what changed and inspect the evidence behind a decision. The AI client handles the user's language. Local tools return reproducible evidence.

## System boundaries

```mermaid
flowchart LR
  User --> Client[AI client]
  Client -->|stdio| MCP[Typed MCP tools]
  MCP -->|offline| S[Bundled snapshot]
  MCP -->|explicit fetch| Providers[OpenAlex / Crossref / arXiv / Europe PMC]
  MCP -->|opt-in read| Z[Zotero Desktop]
  MCP --> DB[(Local SQLite)]
  DB --> P[Personal library and memories]
  DB --> I[Named indexes]
  I -->|baseline copy| L[Versioned reviews]
  L -->|screen and compare| MCP
  DB --> Matrix[Versioned evidence matrix]
  Matrix --> Files[CSV, Markdown, Mermaid and Excalidraw]
  MCP -. explicit JSON handoff .-> Studio[Offline review studio]
  Files -. user opens diagram .-> Diagram[External diagram editor]
```

The AI client launches the Hub over stdio. Bundled queries stay local to the server. Provider requests and Zotero reads are explicit. Review Studio accepts a file selected by the user and has no direct SQLite connection. Diagram export is one way. Check how the AI client handles returned text before using private sources.

Keep the static website independent of the private database. A hosted page cannot safely inherit local database privileges. A versioned user-controlled export can bridge the two later. No private snapshots, API keys, notes or query history belong in Git or CI. Local databases are unencrypted. Tools return content to the AI client, whose data handling applies.

## Decision record

1. Start each living review from a named index. Freeze provider query, source settings and screening criteria. A protocol change starts a separate review so results remain comparable.
2. Persist full bounded snapshots and their included sets. The index is at most four pages of 50 records each. Copying this small dataset makes independent historical reads possible even after an index refresh or removal. Storage grows with versions. Keep deletion explicit and monitor size before increasing limits.
3. Use SQLite revision checks before network access and at commit. Never hold the write lock during provider calls. Mark failed batches as unavailable or retained. Abort on total outage. Compare stable record IDs and substantive fields across all screened records. Ranking changes alone have no scientific meaning.
4. Separate due reminders from network activity. Default to a 30-day interval and an explicit refresh. A local stdio server can stop with the client. An always-on scheduler would require separate consent, storage and operating guarantees.
5. Show changes as leads for human screening. A record leaving a ranked sample is not proof of withdrawal. The assistant must inspect sources before revising conclusions. See [research rationale](RESEARCH.md) and [visual feasibility](VISUAL-RESEARCH.md).

## Multi-agent workflow

```mermaid
flowchart TD
  Lead[Lead defines scope and constraints] --> R[Research]
  R --> Gate[Lead freezes contract and acceptance tests]
  Gate --> C[Implementation owns source]
  Gate --> Q[QA owns independent fixtures]
  C --> V[Integration build and QA]
  Q --> V
  V -->|failure report| C
  V -->|evidence| D[Git and DevOps]
  D -->|approved scope and matching tree| Publish[Lead publishes]
  Publish --> CI[CI and clean install]
  CI -->|regression| C
  CI -->|pass| Done[Pin client examples and recheck]
```

The lead routes messages between task owners. Start with a shared issue or a local task ID and base SHA. Use this payload in task messages. Omit credentials, personal records and machine-specific paths.

```json
{"task":"living-review","base":"<sha>","from":"research","to":"lead","state":"ready","owned":["RESEARCH.md"],"evidence":["source URL or test result"],"risks":["bounded sample"],"next":"freeze schemas"}
```

Research hands off source links and unresolved assumptions. Implementation returns changed files and contract changes. QA sends failures directly to implementation and the lead with reproduction steps. DevOps receives the exact reviewed paths, build result and release target. Only the lead authorizes a release within user scope. Run roles sequentially when capacity is limited. Never let two roles edit one file concurrently. The maintainer agents are separate from the published MCP runtime.

## Research-only role and rolling handoffs

Use hub_research for deep research only. Check primary methods, the plugin directory, code paths and licenses, and community evidence. Give the same actionable brief to the architecture lead, hub_implementation and hub_qa as soon as the finding is available. The lead decides scope, implementation identifies the interface, and QA translates acceptance criteria into independent tests. For missing recipients, record the delivery gap and route through the lead. Correct stale claims by sending a superseding brief. Deliver the consolidated report before implementing a new feature.

The required fields are id, task, base commit, from, to, finding, evidence URLs, limits, decision and acceptance. See [four normalized briefs](quality-briefs.jsonl) from the quality assessment work. The JSONL file summarizes the handoffs for later review. Live delivery uses agent messages in an active session. There is no autonomous background service. Deep research denotes this investigation protocol and does not activate a separate product subscription.

## Ordered roadmap and exit criteria

| Phase | Deliverable | Exit test |
| --- | --- | --- |
| 1 | Architecture, agent roles, research | Review assumptions and agree on schemas before coding |
| 2 | Versioned living review MCP tools | Refresh a real index, reproduce the baseline, simulate partial outages and stale edits |
| 3 | Local review timeline and evidence cards | Compare two versions offline by keyboard and inspect sources without a network request |
| 4 | Linked evidence matrix and graph exports | Preserve citations across keyboard edits and verify deterministic one-way diagram exports |
| 5 | Quality assessment and optional scheduling | Document study-specific criteria, human overrides, consent and stop controls |

The [researcher addendum](ADDENDUM.md) supersedes the original sketch proposal in [visual research](VISUAL-RESEARCH.md). The [offline studio](review-studio.html) handles timeline selection, checklist, notes and matrix edits. Explicit JSON handoffs keep browser scripts outside the database trust boundary. Users edit diagrams in external tools. There is no reverse import of diagram changes.

## Running the team

Open a trusted source checkout in a Codex client that supports [project agents](https://developers.openai.com/codex/subagents). Use a new session after changing agent definitions. Ask the lead to use hub_research, hub_implementation, hub_qa and hub_devops on one task. The role files inherit the host model and permissions. Role instructions define responsibilities. The host sandbox and GitHub permissions enforce access. Nothing starts automatically on installation.

Example request for the lead

> Run the four-role workflow for a review timeline change. Ask research to compare two alternatives. Freeze the interface, assign implementation and QA separate files, then ask DevOps to inspect the release candidate. Report results without publishing.
