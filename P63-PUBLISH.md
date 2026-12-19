# Public npm and MCP Registry release

The tested GitHub launcher remains available. Check the public records before announcing an npm release. A successful dry run, a staged upload or a valid server.json does not create a public listing.

See the [0.22.0 release gates and voluntary field test](P65-RESEARCH.md).

## Build the reviewed archive

Use Python 3.12+, Node 24 and npm 11.15+ in a clean source checkout with the development dependencies installed under mcp-server. Review the exact commit and CI first. Keep publishing credentials out of builds and tests.

```sh
git rev-parse HEAD
python scripts/registry_check.py
python scripts/build_npm.py
python scripts/verify_npm.py
node mcp-server/tests/install.mjs ./.preview-npm/open-research-hub-mcp-0.22.0.tgz
npm stage publish ./.preview-npm/open-research-hub-mcp-0.22.0.tgz --dry-run --ignore-scripts --access public --tag latest --registry=https://registry.npmjs.org/
```

Use an absolute archive path if npx cannot resolve the relative path. Keep the exact archive and pack.json receipt together outside Git. The builder reads committed files and creates the npm edition in an isolated tree. All six snapshots retain their bibliographic fields and links. Abstract text is removed because the license version and attribution for individual excerpts were not consistently recorded. Offline text search has less context. The original GitHub installation is unchanged. See [the publication decision](P63-RESEARCH.md) and [style credits](csl/NOTICE.md).

Do not publish from the repository root or mcp-server directory. Only stage the verified metadata-only tarball. Do not rebuild after staging. npm versions are immutable.

## Owner approval

1. Check the intended public registry and owner with `npm whoami --registry=https://registry.npmjs.org/`. Use `npm login` with the same registry if needed. The owner completes account verification and two-factor authentication directly.
2. Check for name conflicts and existing stages. If absent, repeat the staging command above without `--dry-run` once. If the response is ambiguous, inspect the public version and stage list before retrying.
3. Review the stage ID with `npm stage view`. Download the staged archive in an empty temporary directory with `npm stage download` and the same ID. Compare its SHA-512 to the audited pack.json integrity. Stop on any difference. Approve the reviewed stage on npmjs.com with 2FA.
4. Run `python scripts/registry_check.py --npm` and then `node mcp-server/tests/install.mjs open-research-hub-mcp@0.22.0` with a fresh npm cache and no publisher credentials. Check the diagnostic and stdio search. Keep the archive receipt for the next step.

## Publish only the Registry listing

After npm verification, manually run [the Registry workflow](.github/workflows/registry.yml) on main. Supply the full reviewed commit SHA and the public sha512 integrity string from the exact approved archive. The job checks both the revision and the npm release, verifies the pinned publisher digest and validates the manifest before requesting GitHub OIDC authentication. It cannot publish an npm package. Ordinary CI has read-only repository permissions.

For an interactive alternative, the repository owner can use the official [MCP publisher](https://github.com/modelcontextprotocol/registry/releases) in the checkout. Verify its release digest, run `mcp-publisher validate server.json`, authenticate with `mcp-publisher login github` and run `mcp-publisher publish` once. Use one publication route per version.

Run `python scripts/registry_check.py --registry` to compare the public active Registry version, transport, repository and package with the local manifest and exact npm integrity. A Registry failure after npm success calls for a metadata-only retry after checking the existing record. Never post credentials, verification codes or local logs in issues.
