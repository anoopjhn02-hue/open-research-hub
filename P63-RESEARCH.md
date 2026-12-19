# P6.3 | npm and MCP Registry publication

Decision brief for [619c367](https://github.com/anoopjhn02-hue/open-research-hub/tree/619c367). This document defines gates before publication. It contains no release receipt.

## Recommendation

Proceed with an audited public npm package and then an MCP Registry listing for local stdio. Prefer staged publication with owner review. Keep the existing pinned GitHub installer available until both distribution paths are independently verified. No server endpoint, new application permissions or paid hosting are needed.

| Work | Benefit and trade-off | Estimate |
| --- | --- | --- |
| Review the archive and distribution rights | Prevent accidental disclosure and preserve attribution. Bundled records and third-party styles require separate review. | 2–4 h |
| Stage and approve the first npm version | Gives the maintainer an exact artifact to inspect. Account access and human authentication are needed. | 1–2 h |
| Publish and verify registry metadata | Makes the local server discoverable. Registry availability depends on public package validation. | 1–2 h |
| Validate installed behavior and update instructions | Prevent broken installs or misleading badges. Retain the existing fallback. | 1–2 h |

Budget 5–10 maintainer hours, excluding account verification, rights clearance and registry propagation. Defer automation that gives ordinary CI publication rights.

## Artifact decision

At the reviewed revision, 389 excerpts carried a CC BY label without a version or license URL. The [attribution terms](https://creativecommons.org/licenses/by/4.0/) call for credit, a license link and an indication of changes. The npm edition removes all excerpt text from the bundled snapshots and preserves the 600 bibliographic records and source links. This limits offline matching. The GitHub installer remains unchanged. The original [CSL files and credits](csl/NOTICE.md) retain their [share-alike license](https://creativecommons.org/licenses/by-sa/3.0/). See the [release procedure](P63-PUBLISH.md).

## Release gates

1. **Identity.** Compare the [root manifest](package.json), [server metadata](server.json), built executable and archive. At baseline the intended npm name is `open-research-hub-mcp`, the Registry identity is `io.github.anoopjhn02-hue/open-research-hub` and both versions are 0.21.0. Recheck the actual release version. A registry lookup returning 404 does not reserve a name. Stop on an ownership conflict. Never overwrite another publisher's identity.
2. **Contents.** Run tests and [package checks](scripts/check-package.mjs) on the exact archive. Check the executable, runtime dependencies, licenses, required notices, record attribution and permissions for each redistributed dataset. Remove or replace uncleared material and retest. Exclude local databases, keys, paths, user notes, PDFs, captures and release credentials. Verify the packed CLI from a separate installation directory. Keep the digest for comparison with npm.
3. **npm account.** [Unscoped npm packages](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/) are public. Confirm the authorized npm account against the public registry and review the target distribution tag. Do not send tokens or one-time codes through project files, chat or CI logs. If the account needs sign-in or 2FA enrollment, the owner completes that step directly.
4. **First publication.** [Staged publishing](https://docs.npmjs.com/staged-publishing/) needs npm 11.15.0+ and Node 22.14.0+ for the publisher. The [npm stage reference](https://docs.npmjs.com/cli/v11/commands/npm-stage/) explicitly allows staging a new package. Use an authenticated session, review the staged version and tag, and compare its downloaded artifact to the audited build before approval. Staging can run without a 2FA challenge. Approval requires 2FA. Direct interactive publishing with 2FA is an alternative when the exact artifact has already been inspected. Avoid long-lived bypass tokens. A dry run or pending stage does not establish publication.
5. **npm verification.** Fetch public version metadata independently. Compare name, version, `mcpName`, binary, dist-tag and integrity. Install that exact npm version into an isolated directory with a clean cache. Verify the diagnostic and real stdio search. Keep executable arguments separate from diagnostic flags.
6. **MCP Registry.** The [Registry quickstart](https://modelcontextprotocol.io/registry/quickstart) requires the published npm metadata to carry the matching `mcpName`. Validate the schema, package identifier, version, stdio transport and repository. For the personal namespace, [authenticate via GitHub](https://modelcontextprotocol.io/registry/authentication) using `mcp-publisher login github` as the corresponding owner. Run `mcp-publisher publish` from the reviewed manifest directory. Alternatively, use [GitHub Actions OIDC](https://modelcontextprotocol.io/registry/github-actions) with `mcp-publisher login github-oidc` in a restricted release job on the canonical repository. Pin and verify the publisher binary. Scope the job to read contents and request its identity token. Authentication to npm and the Registry are separate.
7. **Read back.** Query the public [npm package](https://registry.npmjs.org/open-research-hub-mcp) and [Registry record](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.anoopjhn02-hue%2Fopen-research-hub/versions/latest). Confirm the exact release identity and transport. If npm succeeds and Registry publication fails, retry only the metadata step after resolving the cause. Do not blindly repeat a publish after an ambiguous timeout. Advertise each route only after successful independent checks.

## Subsequent releases

[npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) connects package settings to a specific repository and workflow. Prefer a stage-only connection using a supported hosted runner and a dedicated protected release environment. A new connection needs a successful first publication within two days. Configure it only when ready to exercise it. Keep the minimum client test independent from the newer publisher requirements.

If a published artifact is defective, preserve the working GitHub installation path, communicate the affected version, and issue a corrected version after review. Treat any deprecation or removal as a separate decision. Never assume an already distributed artifact can be recovered from every cache.
