# Contributing to Open Research Hub

## Try a workflow in two minutes

[Choose one beta task](https://anoopjhn02-hue.github.io/open-research-hub/feedback.html) and record how far you got. Copy the single-line draft if you want to keep it. You can stop there. To share, paste the reviewed line into the [short beta form](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=beta.yml). GitHub publishes the report under your account when you submit it. Never include personal details or private material.

Facilitating a session or reviewing reports? Use the [field guide and offline counter](P61-GUIDE.md). See the [research brief](P61-RESEARCH.md) for design decisions and limitations.

Download [the standalone demo](https://raw.githubusercontent.com/anoopjhn02-hue/open-research-hub/main/docs/demo.html) and open the saved HTML file locally. Compare claim C2 with the survey wording. Decide what you would change before citing it. Try again using just the keyboard.

If a step is confusing, [share workflow feedback](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=workflow.yml) using a public case ID. We welcome reports about unclear evidence, keyboard access and unexpected next steps. Check for an existing issue first. Use the [compatibility form](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=compatibility.yml) for installation failures.

## Test a client without sharing your research

Follow the [public demo](P58-GUIDE.md). Check open issues first. If something fails, [report a compatibility issue](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=compatibility.yml). Identify the first failing stage and include the Hub, OS, client, Node and npm versions. Reproduce with the public example and summarize the error in your own words. Never paste full configuration, terminal logs, screenshots, machine paths, credentials, PDFs or unpublished projects. Review the public preview. Keep security concerns out of public issues.

A small first pull request can clarify one client setup step or add a fictional failure case to the existing tests. State what you actually observed, including whether you tested a native tool call or only read a config. Keep registry tests mocked in CI. Use permanent public links for factual corrections.

## Suggest a dataset without writing code

[Open a dataset suggestion](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=dataset.yml) or [report a correction](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=correction.yml). Issues are public. Share only the canonical landing page and public metadata. Do not attach files, records about individuals, private links or keys.

A local MCP client can call **prepare_dataset_contribution** to validate a proposed record. It checks structure and duplicate IDs against the installed snapshot. It cannot verify what a license covers. It never opens an issue or sends your draft anywhere. Copy the checked record into the form after reviewing the source.

## Submit a pull request

1. Fork the repository and create a branch. Check existing suggestions and search [the catalog](mcp-server/src/community.json) for the provider ID and DOI.
2. Add one object to `mcp-server/src/community.json`. Keep stable IDs. Use a numeric Zenodo record ID as a string, or a Hugging Face dataset ID in owner/name form. Only direct public, ungated dataset pages are eligible.
3. Use the exact public title, one [subject slug](mcp-server/src/domains.json), 1–10 distinct short keywords and your actual UTC check date (YYYY-MM-DD). Include the dataset DOI if available. Use the provider license identifier from [the allowlist](mcp-server/src/community.ts). Normalize Zenodo cc-zero to cc0-1.0. Never guess a license or copy a linked paper's license.
4. From `mcp-server`, run the commands below with Node 22.13+ and npm. Commit the source JSON and generated `dist/community.json` together. Daily paper refreshes do not overwrite this catalog.
5. In the PR describe one useful query, link the provider page and point to its license statement. Do not change unrelated records or install scripts.

```sh
npm ci
npm run build
npm test
node tests/connect.mjs
```

## Review and corrections

Reviewers check the provider page, identifiers, file availability without a gate, dataset-specific license, relevance, duplicates and privacy risks. If these are unclear, request clarification or leave the record out. CI validates structure, dates, duplicate detection and build parity. Human review is still needed. Suggestions enter the catalog only via a merged change. Pinned installations need an updated revision to see additions.

For code changes, include a regression test and rebuild dist. Test a provider outage with a mock. Live checks are optional and contact external services. Never execute code linked from a paper as part of validation. For changes to the paper pipeline also run `python -m pytest scripts` and `python scripts/verify.py` from the root with the project requirements installed.

## Share a reproducible example

Try a [public sample task](https://anoopjhn02-hue.github.io/open-research-hub/feedback.html) and record the client, version, expected result and where you stopped. Use synthetic questions and public identifiers. Remove personal notes, paths and credentials before submitting a public issue.

If sharing your own experience, disclose your affiliation and ask one specific question about the workflow. Follow each community's rules. Use a runnable demo for [Show HN](https://news.ycombinator.com/showhn.html), review the [Product Hunt launch guide](https://www.producthunt.com/launch) and respect [Reddit's spam policy](https://support.reddithelp.com/hc/en-us/articles/360043504051-Spam). Avoid repeated cross-posts and requests for votes.
