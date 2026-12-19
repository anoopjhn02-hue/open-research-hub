# Connect and test a local client

Use Node.js 24 with npm, or Node.js 22.13 or newer. The Hub runs as a local stdio child process. A chat client that accepts only remote HTTP servers cannot start this package. See the [checked host matrix](P58-RESULTS.md).

## Check the installation first

Use the pinned npx command with --doctor in the [current quick start](https://github.com/anoopjhn02-hue/open-research-hub#connect-in-one-step). First use downloads the source archive and npm dependencies. A revision pin fixes the Hub source. Use a locked checkout when you need reproducible dependency versions.

The npx launcher can request the archive again, even with a warm cache. For reliable offline use, run the following commands from the root of a trusted checkout. Complete the first two setup steps while online. For subsequent starts use the local Node entry directly. Configure the client with the same absolute Node and built file paths without --doctor.

```sh
npm ci --ignore-scripts --prefix mcp-server
npm run build --prefix mcp-server
node mcp-server/dist/index.js --doctor
```

The diagnostic starts a separate stdio server with a temporary Hub home and checks discovery, bundled search, workflow planning and all three local citation styles. It prints one JSON summary including ok, version, tools, resources and papers. A failure exits nonzero. No registry lookup, API key or private library is required. A successful check cannot establish that a separate AI client is configured.

## Register once

Merge just the open-research-hub entry. Preserve other settings. Do not put --doctor in the server arguments. It checks and exits.

| Host | Configuration |
| --- | --- |
| Codex | [TOML](clients/codex.toml). Allow time for the initial package download. Restart the session after changing the entry. |
| Claude Desktop | Merge [mcpServers](clients/mcp.json) into the Developer configuration and restart the application. |
| Claude Code | Use the [portable definition](clients/mcp.json) in a trusted project .mcp.json. Check the selected scope and approvals with `claude mcp list`. |
| Cursor | Use [mcpServers](clients/mcp.json) in .cursor/mcp.json for the project. Check whether the server is enabled. |
| VS Code | Use [servers](clients/vscode.json) in .vscode/mcp.json for editor-managed MCP. For a harness expecting mcpServers use the portable definition instead. Check which host runs commands in remote workspaces. |

If npx cannot start, use an absolute path to the Node executable as command and the absolute path to mcp-server/dist/index.js as the single argument. Keep paths in your local settings. A server started in a terminal without arguments waits for a client. Avoid sending log lines on stdout.

## Two-minute public demo

Ask the client to call search_library with `{"limit":1}`. Verify one record and a positive total. Then call plan_research_workflow with `{"goal":"evidence","detail":"full"}`. Confirm the first tool is map_claim_evidence. Try the following public exercise in that tool.

```json
{
  "claims": [{"id":"C2","text":"Students in shaded rooms reported better concentration."}],
  "passages": [{"tag":"[demo-2 | Page 2]","text":"Students in shaded rooms did not report better concentration."}]
}
```

Inspect the negation warning, pause and check the original wording. A matching trace can point to contrary evidence. Follow the [guided workflow](P57-GUIDE.md) to resume.

For an optional **online** check, call verify_citation with the following public example. This sends the DOI to Crossref and may fall back to DataCite. The example tests a discrepancy observed in the historical catalog. Registry records can change.

```json
{"doi":"10.3390/buildings16245058","first_author_family":"Silva","first_author_full":"Rodolfo Prado da Silva"}
```

Review the checks separately. Full names use given names followed by family name. Missing structured name parts produce unknown. Initials, order and transliteration can produce differences even for the same author.

## If something fails

1. Check node --version and npm --version in the execution environment. Check package download access separately from research provider access.
2. Run the diagnostic. On a discovery error, rebuild or reinstall the same revision. For search or citation failures, check packaged topic JSON and CSL assets.
3. If the diagnostic works, confirm the client loaded the intended scope and launcher. Avoid duplicate registrations. Test a real call after discovery.
4. If a live provider is unavailable, keep the result unresolved. Offline checks can still run. See [safe reporting](CONTRIBUTING.md#test-a-client-without-sharing-your-research).

## Visual brief for a future README

Use the editable [architecture diagram](ARCHITECTURE.md#system-boundaries) as the source. For a narrow screen arrange the client above the stdio process, followed by local data, explicit provider calls and optional Zotero reads. Show Review Studio receiving a user-selected file. Keep the diagram readable as text.

For a future original 3:2 classroom illustration, use this prompt with fictional content only.

> A sunlit classroom window casts parallel shadows across two overlapping paper slips. A magnifying lens highlights a small amber underline on one slip. An open question mark appears on the other. Editorial paper-cut illustration in deep teal, ivory and ochre with crisp ink contours and generous margins. No words, numbers, logos, screenshots or charts.

Keep labels editable outside the artwork. Suggested alt text is “The fictional survey says students did not report better concentration, challenging the proposed claim.” Check contrast and readability at 360 pixels in both themes. No artwork is required to use the demo.
