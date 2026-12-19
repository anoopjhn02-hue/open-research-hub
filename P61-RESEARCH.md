# P6.1 | Community adoption and real-world feedback

Decision brief for [68ab33e](https://github.com/anoopjhn02-hue/open-research-hub/tree/68ab33e). The question is whether first-time users can finish a useful task and explain where they got stuck. This is a research and testing plan. No participant results, adoption counts or conversion rates are inferred from technical checks.

## Decision before implementation

Choose a short, voluntary task with an offline feedback draft. Reuse the [existing public issue form](.github/ISSUE_TEMPLATE/workflow.yml). Keep the [browser explorer](docs/index.html), [practice case](docs/demo.html) and [client setup](docs/install.html) independently usable. No new database, MCP tool, analytics service or paid dependency is needed.

| Decision | Benefit | Cost or risk | Estimate |
| --- | --- | --- | --- |
| Go with a separate guided exercise and visible entry links | A visitor can try a small task without an AI account | Extra navigation and another file in the Pages allowlist | 2–4 h |
| Go with fixed choices, a local preview and manual handoff | A blocked visitor can report the exact step without copying logs | Fixed choices miss nuance. Public GitHub participation selects for account holders | 2–3 h |
| Go with a facilitator guide and repeatable triage | Distinguishes usability failures from technical regressions | Recruiting and reviewing cases take human time | 1–2 h for preparation |
| Go with offline and live checks | Detects mobile, network, privacy and packaging regressions | Simulated users cannot establish educational impact | 2–4 h |
| Defer npm and MCP Registry publishing | Keeps distribution claims verifiable | Pinned archive setup remains longer | 1–2 h for readiness checks, external reviews excluded |
| Decline automatic submissions, behavior tracking and unsolicited outreach | Keeps private research and browsing activity out of project systems | No reliable denominator for all visitors | No infrastructure cost |

The rows total 8–15 maintainer hours. Including the 2–4 hours for the form and counter below gives 10–19 hours before field sessions. A proposed first round is five voluntary 15-minute sessions, plus recruiting and review. Treat that as a planning budget only.

## Baseline and proposed handoff

At the preflight check the [open and closed issue search](https://github.com/anoopjhn02-hue/open-research-hub/issues?q=is%3Aissue) returned zero issues. Anonymous requests to the [npm package](https://registry.npmjs.org/open-research-hub-mcp) and [MCP Registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.anoopjhn02-hue%2Fopen-research-hub/versions/latest) each returned HTTP 404. These point-in-time observations cannot establish usage, name availability or ownership.

Link a self-contained feedback.html from all three hosted pages. A short beta.yml form can accept a reviewed fixed-choice draft while the existing workflow form handles detailed reproductions. Add a local aggregation command for manually reviewed reports only. Validate schema version, allowed fields and choices, reject malformed or unexpected input without echoing it, and emit grouped counts only. Never scrape issues or deduplicate people by identity. Test with synthetic reports, empty input and an invalid field. Budget another 2–4 hours for the form, aggregation and tests.

## Evidence behind the decisions

1. **Lead with an outcome.** [arXiv MCP Server](https://github.com/blazickjp/arxiv-mcp-server) presents a short path from a paper identifier to a section and its citations. Its client instructions distinguish different configuration formats. Use a similarly narrow starting task here. Keep the full tool catalogue as a reference.
2. **Isolate the failure stage.** In [Zotero MCP issue 2](https://github.com/54yyyu/zotero-mcp/issues/2) a local request succeeded while the client integration failed. This single historical report suggests a diagnostic distinction. A valid configuration, a connected server, a listed tool and a useful result each require separate evidence. No frequency or current Hub defect follows from this example.
3. **Observe without coaching.** [GOV.UK usability guidance](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) supports observing small tasks and accounting for assistive technology. Ask the participant to explain their choice before showing a solution. Use fictional content to reduce disclosure risk. The trade-off is less realistic subject matter.
4. **Limit collection.** Follow the [participant privacy guidance](https://www.gov.uk/service-manual/user-research/managing-user-research-data-participant-privacy) when planning sessions. Explain the purpose, what will be recorded, who sees it, retention and how to withdraw. Seek consent before observing. Avoid recordings by default. Public issues are voluntary public communications and should never contain participant notes.
5. **Keep the handoff explicit.** [GitHub supports selecting an issue template by URL](https://docs.github.com/en/issues/tracking-your-work-with-issues/creating-an-issue). Use a fixed template link. Do not encode reports in query parameters. A copied draft can remain local or be shared after review. Opening a page, copying a draft and submitting an issue are distinct events.

Only design patterns were considered. No third-party code, plugins or data need to be imported.

## Implementation and verification brief

| Path | Neutral task | Observable checkpoint |
| --- | --- | --- |
| Evidence demo | Examine fictional case C2. Would you keep the proposed sentence in a slide? Explain why. | The participant can locate the relevant wording and explain the direction of the evidence. Avoid revealing the answer in the prompt. |
| Explorer | Compare two public papers and identify one difference worth checking. | The comparison opens with two records. The user can describe a difference or flag missing metadata. |
| Optional AI client | Connect the local server, find the library search tool and try a public topic. | Record separately where setup stopped and whether the client returned a result. A browser cannot verify a local installation. |

Offer independent, assisted, blocked and skipped outcomes or their equivalents. Collect only explicit choices about the task, progress and point of friction. Leave success unselected by default. Make the preview readable by keyboard and assistive technology. Provide a way to copy manually if clipboard access fails. Reset must clear the draft. Avoid browser fingerprinting, automatic storage, URL imports, network submission and reading existing notes. Explain the public nature of GitHub before navigation. Preserve an account-free way to keep a draft.

QA should simulate a blocked attempt, completion, reset, a failed copy action, narrow screens, keyboard-only operation and a disconnected browser. Verify links under the project subpath. Confirm that the exercise sends no report data, that no private files enter the deployment and that the existing demo still runs independently. Keep the public artifact allowlist explicit in [the beta checks](scripts/test_beta.py).

## Field review and decision rule

Invite students, researchers and maintainers through voluntary project entry points. Include a keyboard or assistive technology pathway. Avoid collecting identities or institution names. Ask what they expected, where they stopped and which cue would have helped. A participant can stop at any time. Keep raw notes outside the repository and agree on a deletion date before the session.

For each task and tested revision, report counts of independent, assisted and blocked attempts. Show skipped tasks separately. If there are no observed attempts, mark the result unmeasured. Keep public self-reports separate from moderated observations. Record one outcome per participant per task in a round and track retests separately. GitHub stars, page requests and automated smoke runs cannot supply the denominator.

Reproduce a reported failure with a public fixture. Prioritize any privacy leak, misleading evidence or inaccessible core path immediately. For smaller issues, look for repeated independent examples, change one cue and repeat the same task. Link the regression test and fixed revision when closing a public issue. Do not promise response times without a staffed review schedule.

## Distribution gate

The [package](package.json) and [Registry candidate](server.json) describe the same 0.21.0 npm identity at the baseline. Local metadata alone cannot establish publisher access. The [MCP Registry quickstart](https://modelcontextprotocol.io/registry/quickstart) requires the matching published npm package and mcpName for this route. The static website cannot act as a hosted MCP endpoint.

Before distribution, confirm namespace control, redistribution rights for bundled records and styles, archive contents, an isolated installation and explicit publication scope. For [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/), use an eligible runner with Node 22.14.0 or newer and npm 11.5.1 or newer. The project's minimum Node 22.13 client test remains useful separately. Keep the pinned source installation available until registry installation has been independently verified.
