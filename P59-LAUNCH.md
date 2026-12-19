# Public beta launch checklist

The supported distribution is the [pinned GitHub archive](https://github.com/anoopjhn02-hue/open-research-hub#connect-in-one-step). This repository contains publishing inputs only. Neither a package manifest nor green CI creates a Registry entry. [Research and design decisions](P59-RESEARCH.md) explain the boundaries.

## GitHub release draft for 0.21.0

**Title** — Open Research Hub 0.21.0 · Try evidence review offline

**Release notes** — Try the three-case classroom exercise before connecting an AI client. Inspect setup commands, open the VS Code registration prompt if you choose, or copy settings into your client. The local server keeps its 66-tool interface. No database migration is needed. See [changes](CHANGELOG.md), [setup](P58-GUIDE.md) and [known limitations](P58-RESULTS.md).

The demo is fictional. The VS Code link depends on browser and application protocol handling. A click requests review. It cannot prove that a client registered or called the server. No live Pages site is required. Existing installations pinned to a prior commit stay there until updated.

**Rollback** — Restore the previously tested [0.20.0 launcher](https://github.com/anoopjhn02-hue/open-research-hub/blob/e9e53b2/clients/mcp.json) or the previous local checkout and restart the client. Keep personal data in its existing location.

## Build and inspect

1. Use the repository root, Node 24 and Python 3.12 with scripts/requirements.txt installed. Check the tree for unrelated files. Run the commands below in Bash.
2. Inspect the archive inventory and hash. The script checks the npm integrity and required paths. A hash is not a signature. Review actual content and redistribution rights separately.
3. Confirm CI on the selected commit, inspect the generated distribution diff and run the GitHub archive install with an isolated npm cache. Verify the three client examples and the setup page target the same tested commit. For an offline start use a built checkout and the Node entry directly.

```sh
python -m pytest scripts
python scripts/verify.py
npm ci --ignore-scripts --prefix mcp-server
npm run build --prefix mcp-server
npm test --prefix mcp-server
node mcp-server/tests/connect.mjs
npm pack --ignore-scripts --json > .preview-pack.json
node scripts/check-package.mjs < .preview-pack.json
node mcp-server/tests/install.mjs "$PWD/$(node -p "require('./.preview-pack.json')[0].filename")"
```

For browser QA run `node scripts/launch-smoke.cjs` with Playwright and Chrome available in the test environment. The check exercises keyboard navigation at 360 and 1280 pixels, blocks HTTP requests and decodes the VS Code link without launching an editor.

## Publication decisions

- **GitHub** — After separate approval, create a draft against the reviewed final commit. Select a new tag only after confirming it is unused. Attach the tested archive, checksum and standalone demo if desired. Verify a clean install of that exact artifact. Have a maintainer review before publishing. Do not replace an existing tag.
- **npm** — Use only the root package. Confirm name control and review the rights to the bundled catalog and [style assets](csl/NOTICE.md). Check publisher identity, authentication and provenance options. A public lookup on 19 December 2026 returned 404 for open-research-hub-mcp. This does not reserve the name. Do not advertise npm installation until the version is public and tested.
- **MCP Registry** — [server.json](server.json) is a candidate for local stdio through npm. Validate against its linked schema and check the package version and mcpName. Verify the GitHub namespace through the official publisher. Wait for a real, installable npm package before submitting. Verify the published listing independently.
- **Pages** — Leave the existing deployment gate alone. Confirm the public URL and the setup links before advertising a hosted demo. Opening a downloaded HTML file requires no Pages deployment.

No release credentials belong in the repository. Keep publication separate from pull request tests.
