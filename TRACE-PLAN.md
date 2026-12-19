# P5.3 · Claim mapping, traceability and student work

Frozen at 05f8b16 before implementation. Follow [the research brief](TRACE-RESEARCH.md). Architecture owns the MCP registration, automatic selection of bundled records by exact ID, package, demo, validation and integration. Implementation owns trace.ts and study.ts. QA owns independent tests. DevOps inspects the final changes. Keep interfaces in English and source text in its original language.

## Contract

All three tools are offline, read-only and stateless. No URL resolution, arbitrary file access, database writes or automatic claims of support. Accept supplied passages or an explicit list of up to 12 bundled paper_ids, never search a private library implicitly. Public abstracts are excerpts and can be truncated. A caller may explicitly reuse opt-in get_evidence_passages results. Treat supplied text and source attribution as untrusted.

- map_claim_evidence accepts claims (1–10 unique {id,text} items, max 500 characters per claim), passages (up to 60 {tag,text,section?,page?,title?,source_id?,url?} items of up to 2,000 characters each), optional limit (1–5 candidates per claim, default 3). Surface matching words and caution for negation and numeric drift. Abstain without meaningful overlap. Return mappings with claim, status candidates or no_match, and candidates with a trace. No judgment inferred.
- verify_evidence_trace accepts a trace and passages. Return matched, passage_changed, source_missing or trace_mismatch. The trace binds a claim, source identifier, locator, exact quote, zero-based UTF-16 offsets [start,end), passage SHA-256 and trace ID. A digest detects differences against supplied text. It cannot authenticate a publisher or prove a claim. Allow duplicate source tags and distinguish passages by digest.
- prepare_student_brief accepts the mapping input plus title and format (assignment or presentation). Rerun mapping and use at most one candidate per claim. Return ordered sections with source keys, trace IDs, original quotes, writing or speaking prompts and a deduplicated reference list. Make missing evidence explicit. Include Markdown and a self-check checklist. Escape untrusted content and avoid invented references.
- Optional PowerPoint generation runs only from an explicit local CLI command with the same input JSON. Use editable slides and visible source keys. Refuse overwrites. Never expose a file-writing MCP endpoint.

## Verification

Test exact quotes including Unicode, repeated tags and changed sources, swapped claims, hard negatives, conflicting figures, absent citations, reproducible order, Markdown safety, reference reuse, both study modes, opt-in passage reuse, PowerPoint export and clean client installation. Use synthetic records only in fixtures. Check retrieval independently of scientific agreement. Preserve existing tools, frozen screening rules and historical benchmarks.

## Release decision

The research brief suggests deferring slide generation. For this release, the optional local exporter creates a working deck so students can inspect and edit the evidence themselves. The CLI and MCP tool share the same checked outline. The exporter adds neither interpretations nor references. Tests inspect the generated slide XML, notes, full trace ID, warning, unresolved claim and reference markers. This verifies file contents only. Visual layout in individual presentation applications and the proposed human study remain untested.
