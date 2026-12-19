import { createRequire } from "node:module";
import type { prepareStudy } from "./study.js";
import { referencesPerSlide, type PlanStep } from "./workspace.js";

const ink = "102F37",
  paper = "FAF9F3",
  jade = "08675D",
  mint = "A8EACB",
  rust = "A53D16";
const number = (i: number) => String(i).padStart(2, "0");
// Keep XML controls out of the document. Full original fields remain in the trace.
const clean = (s: string) =>
  s.replace(
    /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
    "\uFFFD",
  );

function preview(s: string, max: number) {
  const chars = Array.from(s);
  return chars.length > max ? chars.slice(0, max).join("") + "…" : s;
}

export async function renderDeck(
  brief: ReturnType<typeof prepareStudy> & { plan?: PlanStep[] },
): Promise<Uint8Array> {
  // Load the documented CommonJS constructor only when exporting a deck.
  const PptxGenJS: typeof import("pptxgenjs").default = createRequire(
    import.meta.url,
  )("pptxgenjs");
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "Open Research Hub";
  deck.title = "Student research brief";
  let page = 0;
  function sheet(label: string, dark = false) {
    const slide = deck.addSlide();
    const fg = dark ? paper : ink,
      accent = dark ? mint : jade;
    slide.background = { color: dark ? ink : paper };
    function text(
      content: string,
      x: number,
      y: number,
      w: number,
      h: number,
      fontSize: number,
      color = fg,
      bold = false,
      serif = false,
    ) {
      slide.addText(clean(content), {
        x,
        y,
        w,
        h,
        fontSize,
        color,
        bold,
        margin: 0,
        fit: "shrink",
        valign: "middle",
        fontFace: serif ? "Georgia" : "Aptos",
        paraSpaceAfter: 0,
      });
    }
    function rule(y: number) {
      slide.addShape(deck.ShapeType.line, {
        x: 0.72,
        y,
        w: 11.88,
        h: 0,
        line: { color: dark ? "467573" : "B3CCC3", width: 1 },
      });
    }
    text(label, 0.72, 0.35, 10.95, 0.3, 13, accent, true);
    text(number(++page), 12.12, 0.35, 0.48, 0.3, 13, accent, true);
    rule(0.82);
    const step = brief.plan?.find((s) => s.physical_slide === page);
    function notes(s: string) {
      const rehearsal = step
        ? [`${step.budget} seconds`, step.cue, step.question, ""].join("\n")
        : "";
      slide.addNotes(clean(rehearsal + s));
    }
    return { text, rule, notes };
  }

  const cover = sheet("OPEN RESEARCH HUB     /     STUDENT BRIEF", true);
  cover.text(
    brief.title,
    0.72,
    1.18,
    11.8,
    3.45,
    brief.title.length > 90 ? 33 : 46,
    paper,
    false,
    true,
  );
  cover.rule(4.98);
  const linked = brief.sections.filter((s) => s.trace).length;
  [
    ["Claims to check", brief.sections.length],
    ["With a passage", linked],
    ["Evidence gaps", brief.sections.length - linked],
  ].forEach(([label, value], i) => {
    cover.text(number(Number(value)), 0.72 + i * 4, 5.28, 3.7, 0.82, 43, mint);
    cover.text(String(label), 0.72 + i * 4, 6.14, 3.7, 0.43, 18);
  });
  cover.notes(
    "Use the passages as leads. Check the original sources before presenting any claim as a finding.",
  );

  brief.sections.forEach(({ claim, prompt, trace, reference, cautions }, i) => {
    const { text, rule, notes } = sheet(
      "CLAIM TO CHECK     /     " + number(i + 1),
    );
    text(
      preview(claim.text, 205),
      0.72,
      1.03,
      11.8,
      1.95,
      claim.text.length > 130 ? 23 : 29,
      ink,
      false,
      true,
    );
    rule(3.16);
    const linked = trace && reference;
    text(
      linked ? "CANDIDATE PASSAGE     [" + reference + "]" : "EVIDENCE GAP",
      0.72,
      3.42,
      7.24,
      0.34,
      14,
      linked ? jade : rust,
      true,
    );
    text(
      linked
        ? preview(trace.quote, 272)
        : "No passage matched this claim. Try another source or revise the search terms.",
      0.72,
      3.92,
      7.18,
      2.04,
      18,
    );
    if (linked)
      text(preview(trace.tag, 115), 0.72, 6.14, 7.18, 0.74, 14, jade, true);
    text("DISCUSSION", 8.42, 3.42, 4.18, 0.34, 14, jade, true);
    text(prompt, 8.42, 3.92, 4.18, 1.8, 18);
    text(
      cautions.length
        ? "Check " + cautions.map((c) => c.replaceAll("_", " ")).join(" and ")
        : linked
          ? "Read the full passage in context."
          : "Find evidence before citing.",
      8.42,
      5.97,
      4.18,
      0.95,
      15,
      rust,
      true,
    );
    notes(
      [
        claim.text,
        prompt,
        ...(trace
          ? [trace.quote, trace.tag, "Evidence trace", JSON.stringify(trace)]
          : ["No evidence linked."]),
      ].join("\n\n"),
    );
  });

  const check = sheet("BEFORE YOU PRESENT", true);
  check.text(
    "Check your reasoning",
    0.72,
    1.12,
    11.8,
    1.0,
    37,
    paper,
    false,
    true,
  );
  brief.checklist.forEach((item, i) => {
    const y = 2.56 + 1.1 * i;
    check.rule(y);
    check.text(number(i + 1), 0.72, y + 0.1, 0.8, 0.87, 19, mint, true);
    check.text(item, 1.6, y + 0.1, 10.95, 0.87, 19);
  });
  if (brief.plan) check.notes("");
  for (let i = 0; i < brief.references.length; i += referencesPerSlide) {
    const group = brief.references.slice(i, i + referencesPerSlide);
    const { text, notes, rule } = sheet(
      "REFERENCES     /     VERIFY BEFORE CITING",
    );
    group.forEach((r, j) => {
      const y = 1.05 + 1.54 * j;
      if (j) rule(y - 0.09);
      text("[" + r.key + "]", 0.72, y, 1.0, 0.64, 19, jade, true);
      text(
        preview(r.title || r.source_id, 126),
        1.85,
        y,
        10.7,
        0.66,
        18,
        ink,
        true,
      );
      text(
        preview(
          r.url ||
            (r.title
              ? r.source_id
              : "Complete the citation from the original source."),
          165,
        ),
        1.85,
        y + 0.68,
        10.7,
        0.6,
        14,
      );
    });
    notes(group.map((r) => JSON.stringify(r)).join("\n"));
  }
  const bytes = await deck.write({
    outputType: "uint8array",
    compression: true,
  });
  if (!(bytes instanceof Uint8Array))
    throw Error("Unexpected presentation output.");
  return bytes;
}
