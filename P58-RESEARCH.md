# P5.8 Production readiness and real-world validation

Pre-implementation review of d11957a. The checks below are release criteria. Record observed results separately. The goal is to make installation reproducible and expose evidence failures without collecting private research.

## What compatibility means

The [MCP TypeScript SDK example](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-client.md) separates starting a process, discovering tools and invoking a tool. Add a further distinction for the actual host. A [Windows Codex report](https://github.com/openai/codex/issues/38689) describes successful discovery with tools unavailable to the model. This is one report, with no estimate of prevalence.

| Client | Recommended entry | How to check it |
| --- | --- | --- |
| Codex | [TOML](clients/codex.toml) under mcp_servers. The [OpenAI configuration reference](https://developers.openai.com/ja-JP/docs/config-file/config-reference) documents command, arguments and startup options. | Check registration, then call an offline tool in a fresh session. The 120-second timeout in the example allows time for downloads. Check actual tool availability before tuning settings. |
| Claude Desktop | [Portable JSON](clients/mcp.json) under mcpServers. Merge via Developer settings as described in the [local server guide](https://modelcontextprotocol.io/docs/develop/connect-local-servers). | Quit and reopen. Check the server entry and ask for a bundled search. Test with an absolute Node executable and built entry if the GUI lacks the shell PATH. |
| Cursor | [Portable JSON](clients/mcp.json) in project .cursor/mcp.json or user configuration per [Cursor's guide](https://cursor.com/guides/coding-agent-mcp). | Check the configured scope, tool visibility and an approved offline invocation. |
| VS Code | The [configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) distinguishes native Copilot mcpServers in workspace-root .mcp.json or user mcp-config.json from editor-managed servers in [.vscode/mcp.json](clients/vscode.json). | Choose one format suited to the active harness. Check the execution host in remote workspaces. Avoid double registration. |

Record each result as configuration parsed, stdio exercised or native client observed. Keep unavailable clients explicitly untested. Do not edit user settings or send unpublished data for a smoke test.

## Decision brief

Estimates cover one familiar maintainer and focused tests. Allow another 2–4 hours for integration, packaging and release checks. Native tests depend on host availability. CI matrix jobs consume runner time. The proposed offline checks need no model subscription or provider key.

| Area | Recommendation and trade-off | Acceptance test | Effort |
| --- | --- | --- | --- |
| Client compatibility | Go for format and pin validation plus a native test checklist. Mocked hosts miss GUI-specific launch problems. | Parse all templates and compare server name, command, arguments and immutable revision. Report actual host coverage separately. | 2–4 h |
| Real-paper workflow | Go with a small, fixed sample of public records across domains. A live catalog alone makes failures hard to reproduce. | Preserve exact IDs and source language. Inspect original sources. Exercise search, claim mapping, trace checking and an output step. Report missing abstracts and exclusions. | 3–5 h |
| Citation and evidence mismatch | Go with independently reviewed fields and controlled changes. Real registry availability varies. | Include correct, changed and unavailable metadata. Test changed text, missing passages, contrary wording and numeric changes separately. Publish misses and denominators. | 3–6 h |
| Installation and CI | Go for a clean install and packaged stdio check. Keep the direct Node fallback. Avoid a hosted dependency. | Check the published artifact with a new cache and isolated data directory. Test minimum supported Node and a recommended version where possible. Fail on stale generated files. | 3–5 h |
| Visual and demo preparation | Go for an editable diagram brief and an executable public demo. Defer promotional imagery and redesign until client testing. | Verify all names and arrows against a real workflow. Provide a text equivalent. Use synthetic examples for any future screenshots. | 1–2 h |
| Contribution onboarding | Go for a focused compatibility issue form and a short first-contribution path. Free-form logs can expose secrets. | Ask for client, runtime versions, failure stage, expected result and sanitized reproduction. Omit local paths, tokens, private queries, screenshots, PDFs and full configs. | 1–2 h |

## Validation design

1. Freeze public identifiers, source links, checked fields and retrieval dates. [Crossref metadata](https://www.crossref.org/documentation/retrieve-metadata/rest-api/rest-api-metadata-license-information/) can include links, publication relationships and updates. Inspect the publisher record before treating an apparent discrepancy as a mistake. Online and print years can differ. Avoid copying article bodies. Store only necessary permitted public data. Run optional live checks separately from offline CI.
2. Exercise the [metadata comparator](mcp-server/src/citation.ts#L118) and [evidence traces](mcp-server/src/trace.ts) independently. Include a real paper paired with a deliberately altered field, clearly labeled as a test mutation. Report case IDs and outcomes. Matching text can still contradict a claim. Neither a lexical warning nor its absence establishes truth. A small convenience sample cannot establish field-wide accuracy.
3. Keep [locked builds](https://docs.npmjs.com/cli/v11/commands/npm-ci/) separate from first-run network installation. Extend the [existing CI checks](.github/workflows/checks.yml) and reuse the [archive smoke test](mcp-server/tests/install.mjs). Check both published files and SDK interaction. A revision pin fixes the source tree. Transitive dependency resolution during npx installation may differ from a locked checkout.
4. For the future README, show the client, local stdio process, bundled records, human review and optional online boundary. [GitHub diagrams](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) support a source-controlled workflow. Keep the text path usable if a renderer is unavailable. Show a contradictory passage and a pause before revision using [the fictional exercise](examples/student-brief.json).
5. Use [GitHub issue forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms) for reproducible reports alongside [dataset contributions](CONTRIBUTING.md). Required fields cannot enforce redaction. Ask contributors to review the public preview before submission. Route sensitive reports away from public issues.

## Deferred decisions

Defer universal compatibility claims, account-dependent GUI automation, automatic client installation, live provider checks on every pull request and classroom efficacy claims. Revisit with explicit access, representative samples and a consented pilot. No external source code or design assets are needed for this phase.
