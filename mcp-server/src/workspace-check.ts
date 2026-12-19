import { z } from "zod";
import { LibraryError } from "./personal.js";
import { cautions, traceSchema, verifyTrace, type Trace } from "./trace.js";
import { mappingInput, resolvePassages } from "./trace-input.js";

export const auditInput = mappingInput.omit({ limit: true }).extend({
  traces: z
    .array(traceSchema)
    .max(10)
    .describe(
      "Original workspace section traces, at most one per current claim ID. Omit missing traces from this array.",
    ),
});

type Citation = {
  source_id?: string;
  tag: string;
  title?: string;
  url?: string;
};

function checkSources(records: Citation[]) {
  const sources = new Map<string, Pick<Citation, "title" | "url">>();
  for (const { source_id, tag, title, url } of records) {
    const key = source_id ?? tag;
    const known = sources.get(key) ?? {};
    if (
      (known.title && title && known.title !== title) ||
      (known.url && url && known.url !== url)
    )
      throw new LibraryError(
        "Conflicting reference metadata. Check the source IDs.",
      );
    known.title ??= title;
    known.url ??= url;
    sources.set(key, known);
  }
}

const actions = {
  gap: "Link a passage or remove the unsupported claim.",
  claim_changed: "Map the revised claim again before using the old citation.",
  trace_mismatch:
    "Recover the original quotation, location and citation before remapping.",
  source_missing: "Supply the original source and check its location.",
  passage_changed:
    "Compare the revised passage to the original and map it again.",
  matched:
    "Read the passage in context and check whether it supports or challenges the claim.",
};

export async function checkWorkspace(input: z.input<typeof auditInput>) {
  const p = auditInput.parse(input);
  const byClaim = new Map<string, Trace>();
  for (const trace of p.traces) {
    const id = trace.claim.id;
    if (!p.claims.some((claim) => claim.id === id))
      throw new LibraryError("Unknown claim ID in trace.");
    if (byClaim.has(id))
      throw new LibraryError("Duplicate trace for a claim ID.");
    byClaim.set(id, trace);
  }
  const { passages, source_scope } = await resolvePassages(p);
  // Check consistency within each snapshot. A change between snapshots is
  // a per-claim trace mismatch, so the other claims can still be checked.
  checkSources(p.traces);
  checkSources(passages);

  const checks = p.claims.map(({ id, text }) => {
    const trace = byClaim.get(id);
    const status = !trace
      ? "gap"
      : trace.claim.text !== text
        ? "claim_changed"
        : verifyTrace({ trace, passages }).status;
    const flags =
      trace && status === "matched" ? cautions(text, trace.quote) : [];
    let action = actions[status];
    if (trace && status === "matched") {
      if (flags.length) action += " Compare the wording, quantities and units.";
      if (trace.source_id === trace.tag || !trace.title || !trace.url) {
        flags.push("incomplete_attribution");
        action += " Check the source identifier, title and publication link.";
      }
    }
    return { claim_id: id, status, cautions: flags, action };
  });
  return {
    checks,
    source_scope,
    scope:
      "A match checks the stored quotation against the supplied source only. Warnings can miss contradictions. Review attribution and course rules yourself. This check cannot establish truth, originality or academic misconduct.",
  };
}
