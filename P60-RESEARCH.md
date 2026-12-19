# P6.0 public beta decision brief

Pre-implementation review of 5e6368d. P6.0 is a project milestone. The package version and Git tag must describe the actual build. This report defines acceptance criteria. It makes no claim that a deployment or publication has succeeded.

## Decision

Proceed with a small website launch, a GitHub prerelease, accessible README motion and original scene prompts. Retain the local MCP launch model. The public site provides a paper explorer and demonstrations. It cannot launch the visitor's local tools by itself.

Estimates assume one maintainer, including focused checks. External approvals, indexing delays, video generation fees and recruitment are excluded.

| Area | Recommendation and trade-off | Acceptance | Effort |
| --- | --- | --- | --- |
| Website | Go. Preserve search, compare and review. Surface the demo, setup, feedback and beta limits. A redesign adds regression risk. | Test within the repository path, on a narrow screen and with keyboard navigation. Verify downloads and six topic files. | 2–4 h |
| Pages | Go. Use the existing guarded Actions deployment. Branch publishing is simpler but complicates automated refreshes. | Check the public base URL, demo, setup, one live search and the deployed revision after deployment. | 1–2 h |
| GitHub release | Go for a public prerelease after CI and installation checks. Avoid claiming stable status. | Verify a unique tag, correct commit, prerelease flag, published URL and any downloadable artifacts. | 1–2 h |
| README motion | Go for small local SVG illustrations. A looping GIF adds weight and cannot easily respond to motion preferences. | One short pass, static fallback, useful alt text, reduced motion and no external assets. | 2–4 h |
| Video prompts | Go for independently reusable shots and an edit plan. Generated interface text can misrepresent the product. | Original visual language, exact timings, matching transitions and editorial captions. Use genuine demo footage for interface details. | 1–3 h |
| Clients and feedback | Go for available native and SDK checks and a public feedback path. Access varies by host. | Report discovery and invocation separately. Reproduce a fictional case without collecting drafts or private logs. | 2–4 h |
| npm and Registry | Check readiness. Defer submission while ownership, redistribution rights or package availability remain unresolved. | Inspect the archive, compare manifest versions, confirm publisher authorization and verify the live distribution before listing. | 1–2 h |

## Deployment and rollback

The [Pages workflow](.github/workflows/deploy-pages.yml) uploads docs only, uses the github-pages environment and grants the documented [Pages deployment permissions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Select GitHub Actions in the [Pages source settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and enable the repository variable PUBLISH_PAGES. The [daily workflow](.github/workflows/daily-sync.yml) invokes deployment explicitly because bot pushes do not automatically start Pages builds. Preserve the fork opt-in and never publish the repository root as a shortcut.

Check the [explorer](docs/index.html), [simulation](docs/demo.html) and [installer](docs/install.html) as a connected journey. Relative paths must survive project hosting. Verify local browser state and export with fictional records only. Check the exact publication artifact for personal files and unexpected links before launch. If a launch fails, fix the failing path or restore the previous working docs through a reviewed commit. Keep existing client pins usable.

Follow [GitHub release guidance](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) and [release API semantics](https://docs.github.com/en/rest/releases/releases). Confirm the target SHA and stage all approved assets ahead of publication. Mark the release as a prerelease and link it directly. A prerelease cannot be the latest stable release. Never move an existing public tag to repair a defect.

## Visual and editorial safeguards

[SVG image restrictions](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_as_an_image) favor self-contained vectors without scripts, external fonts or interactive dependencies. Keep essential information visible before and after animation. Use a single motion sequence under five seconds including delays, no flashing, and a [reduced-motion rule](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion). The [W3C pause guidance](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) explains why sustained automatic motion needs controls. Inspect actual GitHub rendering and a static image view. Include a text explanation for clients that suppress animation.

For the launch film, use an original classroom, a paper excerpt and a single disputed word as the visual thread. The [Runway prompting guide](https://help.runwayml.com/hc/en-us/articles/39789879462419-Gen-4-Video-Prompting-Guide) recommends beginning with simple motion. Give each clip one action and one camera move. Generate backgrounds separately from real product footage. Composite accurate captions and the verified site address in editing. Never send unpublished research or account details to external video services.

## Distribution and early users

Use the [previous host evidence](P58-RESULTS.md) as a baseline. A config parser cannot demonstrate native execution. Recheck actual client calls where available, record untested hosts, and retain the local Node fallback for unreliable network access. The [workflow form](.github/ISSUE_TEMPLATE/workflow.yml) already solicits reproducible cases. Invite visitors to try the fictional survey and report which step or cue was unclear. Do not infer student outcomes from technical checks.

The [launch checklist](P59-LAUNCH.md) separates GitHub from npm. Confirm namespace and publisher controls under [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) and review the rights to bundled data and third-party styles. The [Registry guide](https://modelcontextprotocol.io/registry/quickstart) requires a matching published package and mcpName for this npm route. A passing schema check alone cannot establish ownership or availability.
