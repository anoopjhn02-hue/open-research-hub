# P6.2 | Distribution, installation and launch film

Pre-implementation decision for [0f0d1bf](https://github.com/anoopjhn02-hue/open-research-hub/tree/0f0d1bf). The goal is to get from the project page to one verifiable paper result. The separate film should demonstrate why checking a source matters. This brief records proposed work and acceptance conditions. It contains no installation or user-study results.

## Decisions

| Scope | Decision and value | Risk and mitigation | Maintainer effort |
| --- | --- | --- | --- |
| Cursor and VS Code | Go. Offer explicit links to open a native installation prompt | Browsers and policy can block custom schemes. Keep manual settings and command preview | 2–4 h |
| Codex and Claude | Go. Offer copyable CLI and config options generated from the same public archive | A CLI command changes client settings when run. Keep registration and test commands separate | 2–3 h |
| Diagnostics and onboarding | Go. Show an explicit doctor command and a first real search from the README and setup page | Browser code cannot inspect local processes. Use the local diagnostic and explain what it proves | 2–3 h |
| Package and Registry | Go for readiness checks. Defer publication and token configuration | Namespace, redistribution and publisher permissions need independent verification | 2–4 h excluding approvals |
| Launch film | Go for an original 36-second motion design using the existing storyboard, real public demo captures and editorial typography | Small controls become unreadable on mobile. Crop to the relevant claim, supply legible captions and test playback | 4–8 h plus local rendering |
| Verification | Go for decoded links, fresh install, live page, packaging and CI | A decoded link alone cannot prove native installation. Report evidence per client | 2–4 h |

These are planning estimates for one maintainer. Existing local assets and offline rendering avoid a paid service. No extra MCP endpoint, browser extension, telemetry, credentials or database migration is required.

## What the evidence changes

1. **Provide a recoverable handoff.** [Microsoft Playwright MCP](https://github.com/microsoft/playwright-mcp#readme) pairs install links with manual instructions. A [Cursor community bug report](https://forum.cursor.com/t/deeplink-helper-for-mcp-installation-is-broken/124465) documents a broken generator and a subsequent fix. This is historical evidence for keeping a fallback, not a current failure rate. Use an ordinary HTTPS link from the README to the [setup page](docs/install.html). Keep the two native schemes on that page. A redirect service would add another dependency and another place where a public configuration travels.
2. **Preserve the exact payload boundary.** The [Cursor install-link specification](https://cursor.com/docs/context/mcp/install-links) redirects to [the current guide](https://docs.grok.com/build/agents-window/mcp/install-links), which still documents `cursor://anysphere.cursor-deeplink/mcp/install?name=open-research-hub&config=...`. Encode the single server object with command and args as JSON, standard Base64, then percent-encode it. The pinned launcher uses ASCII. Keep the name outside this object. Base64 is reversible. Include no keys, paths supplied by a user or query-string overrides.
3. **Test each format separately.** Retain the existing `vscode:mcp/install?` followed by URI-encoded JSON containing name, command and args. The [VS Code setup guide](https://code.visualstudio.com/docs/agent-customization/mcp-servers) and [client config](clients/vscode.json) cover the separate servers map for workspace settings. [Cursor and desktop JSON](clients/mcp.json) use mcpServers. Preserve unrelated entries. Require a deliberate click and the host's own review.
4. **Distinguish setup from execution.** [Codex](https://developers.openai.com/codex/mcp/) accepts `codex mcp add open-research-hub -- npx -y ARCHIVE` and a [TOML entry](clients/codex.toml). [Claude Code](https://code.claude.com/docs/en/mcp) accepts `claude mcp add --transport stdio open-research-hub -- npx -y ARCHIVE`. Replace ARCHIVE with the tested immutable URL. Claude Desktop uses separate JSON settings. Client list commands can show registration or connection. A tool result provides stronger evidence. The [prior checks](P58-RESULTS.md) distinguish those stages.
5. **Show one practical outcome.** A student can try [fictional case C2](docs/demo.html) before installing anything. A researcher can ask a connected client to run search_library with limit 1 and identify one returned record. Keep the [feedback paths](docs/feedback.html) for discovery and invocation distinct. No private examples or screenshots are needed.

## Distribution gates

Compare [package.json](package.json), [server.json](server.json), the packed file list and the built CLI. Check the npm identifier, version, repository owner, mcpName, stdio transport and fresh archive installation. Keep pinned GitHub instructions until registry installs work independently. A missing public package does not establish namespace control. Review rights for bundled data and styles before wider distribution.

[npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) uses OIDC and requires npm 11.5.1+ and Node 22.14.0+ for the publishing environment. Keep the separate 22.13 client compatibility baseline. Do not grant publishing powers to normal CI. The [MCP Registry quickstart](https://modelcontextprotocol.io/registry/quickstart) requires the matching published npm artifact and namespace verification for this route. A schema-valid manifest cannot prove either condition. A static site cannot serve as a remote MCP server.

## Acceptance and rollback

The film can use a locally composed original score with a quiet beat at the negation and a short resolving interval over the title. Keep the meaning clear with sound muted.

- Decode both links offline and compare every command argument to the client fixtures. Check keyboard use, mobile width, unavailable clipboard, no automatic launch and no external page dependencies. Test the public project subpath.
- Run the diagnostic separately from registration. Keep diagnostic flags out of server commands. Check fresh installation, server discovery and a real local call. Record native client coverage honestly. Keep the previous archive pin if the runtime is unchanged.
- Follow [One word changes the answer](P60-VIDEO.md) with original paper and lens motion, a readable C2 negation, fictional labels and a final site address. Composite the actual interface from a clean profile. Avoid account details, fabricated results and third-party footage. Check duration, start and end frames, contrast, audio where used and playback. Keep raw renders outside the public package and Pages artifact.
- If a handler fails, remove its shortcut and retain the manual configuration. If a package check fails, continue the tested GitHub path and investigate before publishing. Never interpret a click as adoption.
