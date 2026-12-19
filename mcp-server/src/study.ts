import { z } from "zod";
import { LibraryError } from "./personal.js";
import { mapClaims, mapSchema, verifyTrace, type Trace } from "./trace.js";

export const studySchema = mapSchema.extend({
  title: z.string().max(200).regex(/\S/),
  format: z.enum(["presentation", "assignment"]),
});
type Reference = {
  key: string;
  source_id: string;
  title?: string;
  url?: string;
};
type Section = {
  claim: Trace["claim"];
  prompt: string;
  trace?: Trace;
  reference?: string;
  cautions: string[];
};
// Only generated headings, source markers and checkboxes are Markdown.
const safe = (s: string) =>
  s
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim()
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\*_~#|!\[\]()$\x60]/g, "\\$&");

export function prepareStudy(input: z.input<typeof studySchema>) {
  const p = studySchema.parse(input);
  const slides = p.format === "presentation";
  const { mappings } = mapClaims(p);
  const sources = new Map<string, Reference>();
  const sections: Section[] = mappings.map(({ claim, candidates }) => {
    const best = candidates[0];
    if (!best)
      return {
        claim,
        cautions: [],
        prompt:
          "No matching evidence. Find a relevant primary source or revise this claim before using it.",
      };
    const { trace, cautions } = best;
    if (verifyTrace({ trace, passages: p.passages }).status !== "matched")
      throw new LibraryError("Recheck the original passage.");
    const { source_id, title, url } = trace;
    const ref = sources.get(source_id) ?? {
      key: "S" + (sources.size + 1),
      source_id,
      title,
      url,
    };
    if (
      (ref.title && title && ref.title !== title) ||
      (ref.url && url && ref.url !== url)
    )
      throw new LibraryError(
        "Conflicting reference metadata. Check the source IDs.",
      );
    ref.title ??= title;
    ref.url ??= url;
    sources.set(source_id, ref);
    const prompt = slides
      ? "Speaker notes: Explain the finding in your own words. What limitation should the audience hear?"
      : "Interpretation: How does this excerpt bear on your claim? Write a counterargument and discuss one study limitation.";
    return { claim, prompt, trace, reference: ref.key, cautions };
  });
  const references = [...sources.values()];
  const checklist = [
    "Reopen each original paper and check the quote, locator and study context.",
    "Check negation, numbers, units and competing explanations. Resolve missing evidence.",
    "Complete bibliographic details from the original publication in the required citation style.",
    "Use your own reasoning and follow course rules for quotations and AI assistance.",
  ];
  const lines = [
    "# " + safe(p.title),
    "",
    "Working outline for human review. Source markers identify passages to check. Claims remain unverified.",
  ];
  sections.forEach(({ claim, prompt, trace, reference, cautions }, i) => {
    lines.push(
      "",
      "## " + (slides ? "Slide " : "Section ") + (i + 1),
      "",
      "Proposed claim (" + safe(claim.id) + "): " + safe(claim.text),
    );
    if (trace) {
      lines.push(
        "",
        "Candidate passage [" + reference + "] " + safe(trace.tag),
        "",
        "> " + safe(trace.quote),
        "",
        "Trace " +
          trace.trace_id +
          " · UTF-16 [" +
          trace.start +
          ", " +
          trace.end +
          ")",
      );
      if (cautions.length)
        lines.push(
          "",
          "Check " +
            cautions.map((c) => c.replaceAll("_", " ")).join(" and ") +
            ".",
        );
    }
    lines.push("", prompt);
  });
  lines.push("", "## References", "");
  for (const ref of references)
    lines.push(
      "- [" +
        ref.key +
        "] " +
        [ref.title, ref.source_id, ref.url]
          .filter((s): s is string => !!s)
          .map(safe)
          .join(" · "),
    );
  if (!references.length)
    lines.push("No linked sources. Research is still needed.");
  lines.push(
    "",
    "## Self-check",
    "",
    ...checklist.map((s) => "- [ ] " + s),
    "",
  );
  return {
    title: p.title,
    format: p.format,
    sections,
    references,
    checklist,
    markdown: lines.join("\n"),
  };
}
