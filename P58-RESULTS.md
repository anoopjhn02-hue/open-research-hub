# Release checks for 0.20.0

Observed on 19 December 2026. See the [research brief](P58-RESEARCH.md), [setup guide](P58-GUIDE.md) and [CI history](https://github.com/anoopjhn02-hue/open-research-hub/actions/workflows/checks.yml). These results describe specific configurations.

## Client evidence

Windows, Node 24.19.0, local built entry and isolated test profiles. Client settings in the user's normal profiles were left alone.

| Client | Observed | Still unverified |
| --- | --- | --- |
| MCP TypeScript SDK | Connected by stdio, found 66 tools and 6 resources, exercised search, workflows and citation styles | Other SDK versions |
| Codex CLI 0.179.0-alpha.5.1 | App server discovered 66 tools and 6 resources. An ephemeral thread called search_library and reported 600 records. | Model selection, desktop chat interaction |
| Claude Code 2.1.289 | mcp list reported a connected local server | Tool execution through a model |
| VS Code 1.151.1 | CLI registered the pinned archive definition in an isolated profile. Checked the saved arguments against the then-current template. | Copilot discovery and calls |
| Claude Desktop and Cursor | Shared JSON launcher parsed and compared to the other examples | Native registration, discovery and calls |

The [configuration checks](scripts/test_client_configs.py) compare the exact source pins, formats and launcher arguments. SDK checks and native observations answer different questions. No model output was scored.

## Installation and continuous integration

A fresh GitHub archive install in a separate Windows npm cache passed the SDK exercise and --doctor. The documented npx command succeeded with download access. Forcing npm offline with the same cache returned ENOTCACHED. The local built Node entry avoids that launcher dependency. The diagnostic uses local data after startup.

The initial Linux Node 22.13.0 package test failed because npx treated the absolute tarball path as a command. Supplying the local package and executable separately fixed the invocation. Both the [minimum-version packaged test and Node 24 checks](https://github.com/anoopjhn02-hue/open-research-hub/actions/runs/50517330682) passed. The latter included 138 Node tests, 14 Python tests, generated file parity, MCP checks and the diagnostic.

## Public records and controlled changes

Four convenience cases from [snapshot d11957a](https://github.com/anoopjhn02-hue/open-research-hub/tree/d11957a/docs/topics) had usable abstract text. No records were dropped from this set. The snapshot as a whole contained 600 records with 389 available abstracts. The four were selected for inspectable quantitative statements. They cannot establish general accuracy.

| Publisher record | Quantity checked | Snapshot first author versus Crossref |
| --- | --- | --- |
| [Magnesium repair](https://link.springer.com/article/10.1007/s44270-026-00044-y) | 27% | Junzhen Yi matched |
| [Concrete printing](https://www.mdpi.com/2075-5309/16/24/5058) | 50% OM | Rodolfo Prado da Silva differed from Rafaela K. R. Silva |
| [Automated vehicles](https://www.nature.com/articles/s41467-026-81148-6) | 5,358 | Peidong Mei matched |
| [Household survey](https://www.mdpi.com/1911-8074/19/12/1027) | 1,113 | Nuriddin Javliev matched |

Live verify_citation lookups returned four Crossref records. All four titles, publication years and family names matched. Three full names matched. The [fourth registry record](https://api.crossref.org/works/10.3390/buildings16245058) agreed with the publisher on the first author. The historical snapshot remains unchanged. Investigate the source before using that citation. The tool compares only fields explicitly supplied.

The [offline tests](mcp-server/tests/real-papers.test.ts) freeze small excerpts and public metadata independently of future daily refreshes. Search ranked the intended paper first in each of four queries against this four-record fixture. The original paraphrases matched 4/4 using the longer bundled abstract text and **3/4** with the short excerpts. The vehicle paraphrase lost enough overlapping words to miss. Explicitly mentioning the US and China yielded a trace for that fourth excerpt. This revised case is a diagnostic example, not an independent improvement estimate.

Using the four context-aligned cases, altered numbers triggered 4/4 number warnings, negated wording triggered 4/4 negation warnings, and changed or missing passages produced the corresponding status in all four cases each. Four changed years produced metadata mismatches and four simulated outages stayed unavailable. DataCite fallback used mocked responses. These are warning and trace checks. They do not establish scientific support, authorship identity or publication quality.
