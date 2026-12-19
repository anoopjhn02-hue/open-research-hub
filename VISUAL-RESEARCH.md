# Visual planning and evidence review

**Design decision.** Keep research retrieval and review history in MCP. Build an optional, local-first visual workspace starting with a review timeline, evidence cards and a keyboard-accessible list. Add drawing once annotation anchors survive updates. This report describes proposed work and acceptance tests. Cost and performance figures are planning estimates.

## What the current project supports

[The browser explorer](docs/index.html) already supports comparing papers, editing a research question, taking review notes and exporting Markdown. It stores a review under `review-v1` in browser storage. [The offline builder](scripts/offline.py) injects paper data into the same HTML template. A new external JavaScript dependency would need explicit packaging for that single-file distribution. [Pages deployment](.github/workflows/deploy-pages.yml) uploads the entire docs directory when enabled. Never put private examples, exports or database files there.

The [MCP server](mcp-server/src/index.ts) runs as a child process using [standard input and output](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports). The browser has no implicit connection to that process. Start with a user-selected JSON file containing only reviewed public metadata and version identifiers. The browser owns layouts, labels and sketches. The MCP database owns saved evidence. A board import cannot edit that database. A future direct connection would require a separate authenticated transport, explicit consent, origin validation and its own security review.

## A researcher's workflow

1. **Plan.** Write a question, choose the evidence to include and assign tasks to Search, Screen, Compare or Write. Each task has an owner, due date, completion state and optional source links. Offer an ordered list and a board over the same tasks.
2. **Compare versions.** Select two saved observations and show the exact search scope, observation times, available sources and denominator before presenting changes. Separate new records, metadata changes and records missing from the latest sample. Offer a text summary and a table with filters. Keep a visible warning for incomplete source coverage.
3. **Investigate.** Select a changed paper, inspect its title, DOI and prior version side by side, then connect it to a question. Let the reviewer label each connection as supporting, challenging or uncertain and record a reason. A copied citation or a drawn arrow alone cannot establish support.
4. **Sketch.** Draw a relationship or annotate an evidence card. Keep an optional typed explanation next to each mark. If a source disappears, retain its original label and mark its link for review. Never silently move a mark to another paper.
5. **Revisit.** Offer a queue of unresolved decisions. On export, preview exactly which titles and notes will leave the workspace. Export the selected evidence as Markdown for readers and a separate JSON board for further editing.

This design follows the emphasis on documented search updates and transparent version reporting in [Cochrane chapter 21](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-21) and [PRISMA-LSR](https://www.bmj.com/content/387/bmj-2024-079183). A result disappearing from a capped provider page may reflect ranking, an outage or changed metadata. Only label a paper retracted with separate evidence. Automated screening alone cannot certify a systematic review.

## Rendering choices

| Approach | Strength | Trade-off and decision |
| --- | --- | --- |
| Native HTML and [SVG](https://developer.mozilla.org/en-US/docs/Web/SVG) | Real buttons, editable labels, scalable links and addressable paths | Choose this first. Render only the selected group and nearby cards. Very large DOM trees need measurement. |
| [Canvas](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/canvas) | Efficient redraw of densely sampled strokes | Bitmap content requires separate semantics, hit testing and high-DPI handling. Add an ink overlay only if profiling demonstrates lag. |
| [Cytoscape.js](https://js.cytoscape.org/) | Network layouts, graph analysis and neighborhood traversal | Evaluate if multi-hop citation maps become a core task. A graph layout can disrupt a manually arranged plan. Keep user positions locked unless relayout is requested. |
| [Excalidraw](https://docs.excalidraw.com/docs/%40excalidraw/excalidraw/installation) | Mature freeform shapes and editing | Consider a separate editor if demand extends beyond annotations. Its component integration and asset packaging increase maintenance for the static explorer. |

Use a version selector, count badges with labels, and a change table before implementing a network. A graph answers “How are these papers related?” while a table answers “Which five changes should I check today?” Make both views resolve to the same evidence IDs. A heatmap should expose counts and denominators in each cell, plus a drill-down to its papers.

## Proposed contract and controls

| Object | Required properties | Validation rule |
| --- | --- | --- |
| Review import | schema version, review ID, observation ID, timestamp, coverage, records | Reject unknown schemas. A second import of the same observation must be idempotent. Flag conflicts. |
| Evidence | observation ID, canonical paper ID, title, optional DOI and source URL | Use the exact pair of observation and paper IDs. Similar titles never imply identity. |
| Card | card ID, kind, text, optional evidence key, coordinates and lane | Keep user annotations distinct from imported evidence. |
| Link | link ID, endpoints, relation, reviewer rationale | Require existing endpoints. Display relation text in the list view. |
| Stroke | stroke ID, anchor ID or board, ordered points, width, color token, optional caption | Accept only finite coordinates and allowlisted styles. Generate SVG geometry locally. |

Use [Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Using_Pointer_Events) for pen, touch and mouse. Capture the active pointer, handle cancellation and batch redraws per animation frame. Convert screen coordinates through the inverse [SVG screen transform](https://developer.mozilla.org/en-US/docs/Web/API/SVGGraphicsElement/getScreenCTM). Store card marks as fractions of card width and height and board marks in world coordinates. Commit a stroke as one undoable command. Restrict touch scrolling suppression to the drawing surface in ink mode. Keep text and selection usable elsewhere.

Store boards and strokes in separate [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) stores with a transaction per edit and a board revision check for simultaneous tabs. Do not migrate or overwrite existing review notes automatically. Handle denied storage, [quota failures and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) with a visible unsaved indicator and a manual JSON export. Test both a stable localhost origin and the offline file. Browser persistence is never the only backup.

## Release gates

- **Privacy and safety.** Prefer a dedicated local origin for private work. Browser storage is origin-scoped and other projects can share a [Pages host](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Default to a metadata-only export. Keep secrets, private notes, full articles and drawings out of that export. No background uploads or fetching URLs from imports. Render text with safe DOM APIs following [OWASP guidance](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html). Reject executable markup, raw SVG, non-HTTP(S) links, credentials, duplicate IDs and malformed references. Start with a 5 MiB file limit and 100,000 points per board. Validate before replacing state.
- **Accessibility.** Provide Move to lane, select-two-to-link, zoom buttons and keyboard undo. All planning actions must work without dragging. Pair keyboard access with single-pointer alternatives per [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html). Aim for 44 CSS pixel touch controls and test [minimum target sizing](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Verify focus order, contrast, screen-reader labels, wrapping of long technical terms, 200% zoom and narrow screens.
- **Reliability.** Test a 200-paper import, stale provider batch, duplicate import, removed and reappearing paper, two-tab edit conflict, interrupted pen gesture, blocked storage and export/reimport. Compare the restored card positions and evidence keys. Test with networking disabled and inspect requests for unexpected outbound data.
- **Performance targets.** On a documented midrange laptop and phone, measure 200 records, 50 visible cards and 500 strokes. Target first usable view within two seconds and p95 ink feedback below 50 ms. If missed, simplify strokes, hide off-screen objects and profile again before adding a renderer.

## Delivery estimate

| Stage | Deliverable and exit condition | Engineer-days |
| --- | --- | ---: |
| 1 | Define a versioned, redacted exchange contract. Verify imports against synthetic fixtures and preserve the existing offline build. | 2–3 |
| 2 | Build timeline and change table. Reconcile every count with its underlying records, including incomplete searches. | 3–5 |
| 3 | Add task cards, evidence connections, list controls and board backups. Reopen a board after a review update without losing notes. | 4–6 |
| 4 | Add pen input, undo and anchor handling. Pass the release gates on desktop and mobile. | 5–8 |

Allow **14–22 engineer-days** for one contributor with existing browser test infrastructure. Re-estimate after the contract prototype. The first four stages require no new hosted database, paid drawing service or model subscription. Device testing, maintenance and any future real-time collaboration require separate budgeting. Defer live multi-user editing until independent offline use and conflict recovery have been validated.

## Prototype status

[Review studio](review-studio.html) is a standalone feasibility prototype outside the deployed docs directory. It accepts one results page containing aggregate counts, without paper text or MCP database access. Its sketchpad uses SVG polylines and pointer capture. A JSON download keeps checklist items, notes and strokes for manual restoration. Unsaved edits are lost on reload. A text area provides an alternative to drawing. The prototype does not implement IndexedDB, evidence anchoring or real-time collaboration. The production targets above remain open.

With Chrome and Playwright available, run `node scripts/studio-smoke.cjs` from the project root. It uses the local HTML file, checks an incomplete history, loads a synthetic history, edits a cited matrix cell and verifies its export, restores a JSON download, rejects malformed input and checks a narrow layout. It also fails on unexpected HTTP requests. Desktop emulation does not establish stylus or mobile device performance.
