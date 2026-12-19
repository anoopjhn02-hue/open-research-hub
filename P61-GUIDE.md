# First beta feedback round

[Choose a task](https://anoopjhn02-hue.github.io/open-research-hub/feedback.html) or open [feedback.html](docs/feedback.html) locally to prepare a report. A browser can run the exercise without an account. Visiting the hosted pages requires a connection. Client tasks require a local MCP client and may involve its provider.

For a neutral first attempt, [try one task](https://anoopjhn02-hue.github.io/open-research-hub/beta.html) before opening a worked example. Organizers can use the [session kit](P67-KIT.md) and [dashboard](https://anoopjhn02-hue.github.io/open-research-hub/beta-dashboard.html). Use separate batches for each round and edition.

## For participants

Pick a task that fits your work. Stop at any time. If a step fails, record where you stopped. A skipped task means you did not try it.

| Task | Try this | What counts as finishing |
| --- | --- | --- |
| compare | Compare two public papers in the explorer. | Identify a difference worth investigating or a field you could not compare. |
| evidence | Read the fictional survey in C2 of the demo. Would you use the proposed sentence on a slide? | Explain your decision from the wording of the passage. |
| discovery | Connect your client and look for `search_library`. | Find the actual tool in the connected server's list. |
| invocation | Ask the client to call `search_library` for papers with GitHub links. | Inspect the returned tool result. An empty result can still demonstrate a successful call. A generated answer alone cannot. |

For a guided exercise, open the [student path](https://anoopjhn02-hue.github.io/open-research-hub/quick-start.html#student) or [researcher path](https://anoopjhn02-hue.github.io/open-research-hub/quick-start.html#researcher). Pick the matching task in the feedback page. The checklists do not submit results.

Choose the outcome and the main difficulty. Use **Save .txt** to download `orh-feedback.txt`. Give it to the facilitator who invited you through an agreed private channel, or choose **Share via device** in a supported browser. Check the app and recipient before sending. The file contains just the preview line. Your messaging app or file system may reveal your identity. The project cannot see downloads or confirm delivery. Clear leaves external copies intact.

You can keep the draft privately. Copy puts it on the system clipboard, which may be shared across devices. Clearing the page does not erase clipboard history. If you choose to share, review the line and paste only that line into the [public beta form](https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=beta.yml). Your GitHub account will be visible. Avoid screenshots, logs, private research and information about other people.

## For facilitators

Use this invitation on project pages or with volunteers who have opted in.

> Help us improve a research task in 15 minutes. Choose a fictional example or public paper. You may stop or skip any step. You can participate without posting publicly. We are testing the instructions and interface.

1. Before the session explain who will see the results, how to withdraw and when notes will be deleted. Get consent. Avoid recordings and personal identifiers. Offer keyboard or assistive technology access.
2. Use one build per round. Record its revision outside the draft. Start with the task table and wait before offering help. Use a clean browser profile and public examples. Do not ask to view account settings.
3. Ask “What did you expect here?” and “Which cue would have helped?” Record one agreed outcome per task. Mark assisted completion separately. Keep private notes outside the checkout and delete them as agreed.
4. Keep public self-reports, moderated observations, automated tests and retests in separate batches. A public report without a known revision belongs in an unknown-revision batch. The draft prefix identifies a format, not the installed software.

## Run a private pilot

Invite adults through a neutral organizer. Offer a browser-only path and ask about access needs. Explain who can see the notes, retention dates, how to withdraw and how to contact the facilitator. Participation is voluntary and unrelated to grades or supervision. Do not collect names, private work, logs or recordings in the exercise. Agree on a private delivery channel first. The optional GitHub issue is public.

For a 30-minute session, allow 3 minutes for consent, 8 for comparison or optional client setup, 6 for finding a public paper, 8 for a claim check and 5 for feedback. Ask for a first decision before revealing the demo answer. Record whether the participant found the wording and locator separately from their confidence. A checked box or a matching trace does not prove a claim.

Keep participant observations outside the repository. Separate self-reports from observed correctness, skipped tasks from attempts and unknown versions from verified builds. Only count a reviewed line once if the same participant sent it through two channels. The file format cannot identify duplicates. Do not use report counts as unique user counts.

## Count reviewed drafts

From a [source checkout](https://github.com/anoopjhn02-hue/open-research-hub), run the command below with Python 3. Feed it only approved draft lines via standard input, one per line. Do not run pasted issue text as commands. This synthetic example is for testing the counter.

```sh
python scripts/feedback.py
```

```text
ORH61|compare|independent|none
ORH61|invocation|blocked|setup
ORH61|evidence|skipped|none
```

End input with Ctrl+D on Unix or Ctrl+Z then Enter on Windows. Expect three reports and two attempts. Verify the skipped count separately. Each row counts once, including identical lines. Review duplicate submissions manually before counting. Each batch accepts up to 10,000 lines of at most 128 bytes each. Invalid input must be corrected before any total is used. Never paste issue bodies or raw observations into the counter.

For each batch, report the source, revision, task, attempts, outcomes, skips and most common barriers. Barrier counts cover all reports, including skips. Zero attempts means **unmeasured**. Voluntary reports cannot establish success rates for the whole community.

## Decide what to fix

Reproduce privacy concerns, misleading evidence and blocked accessibility paths immediately using safe examples. Handle sensitive reports privately. For other problems, group recurring obstacles, change one instruction or control and retest with the same task. Track the fix by issue and commit. Close the loop with a public reproduction and regression check that reveal no participant details.

**Starting point.** No participant sessions are included in this guide. The [research brief](P61-RESEARCH.md) records the pre-launch issue search and its limits.
