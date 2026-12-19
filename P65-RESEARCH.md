# Public release and adoption study · 0.22.0

Decision after the release, Registry and usability reviews of 359f92e. Proceed with the metadata-only npm edition once the installation text agrees with the package. The public services both returned 0.21.0 as latest and 404 for 0.22.0 during preflight. These are preflight observations, not publication receipts.

## Release gates

1. Require green CI on the reviewed commit. Use the [publication runbook](P63-PUBLISH.md). Check that all 600 records omit abstracts, the package has no private files and the installed server reports 69 tools by default. Keep the pinned GitHub archive available for readers who need offline abstract search.
2. Follow [npm staging](https://docs.npmjs.com/cli/v11/commands/npm-stage/). Compare the downloaded stage with the approved SHA-512 receipt before account approval. Verify the public version, latest tag, integrity and a fresh installation before proceeding.
3. Check [package ownership](https://modelcontextprotocol.io/registry/package-types) and use [GitHub OIDC](https://modelcontextprotocol.io/registry/github-actions) for the Registry. Confirm the active latest listing matches the npm identifier, version, repository and stdio transport. If listing fails, retry only the missing step after checking public state.

## Voluntary field test

Use [the sample tasks](https://anoopjhn02-hue.github.io/open-research-hub/feedback.html) with public papers. Try setup in a desktop client, find a paper and follow a claim to its source. Record each outcome as completed, stopped or skipped and capture one obstacle in plain language. Ask for the client, edition and version only with consent. The exercise ID identifies the task, not the software version.

For each task and edition report completed attempts over completed plus stopped attempts, alongside the raw counts and skipped tasks. Leave the rate undefined with no attempts. Review recurring obstacles before changing defaults. Keep automated checks and downloads separate from participant evidence.

Follow the [usability testing guide](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) and [participant privacy guidance](https://www.gov.uk/service-manual/user-research/managing-user-research-data-participant-privacy). Review feedback locally. Posting a public GitHub issue reveals the account. Omit private research, credentials, paths, logs and participant identities. No background reporting or recruitment is enabled by this release.
