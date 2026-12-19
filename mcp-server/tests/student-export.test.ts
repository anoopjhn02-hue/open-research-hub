import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { XMLValidator } from "fast-xml-parser";
import { studentBrief, resolvePassages } from "../src/trace-input.js";
import { exportStudent } from "../src/student-export.js";
import { bundledPapers } from "../src/semantic.js";
import { verifyTrace } from "../src/trace.js";

test("snapshot-only selection is explicit, unambiguous and traceable offline", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("no network");
  });
  const docs = await bundledPapers();
  const paper = docs.find((p) => p.abstract && p.abstract.length > 120)!;
  const paper_ids = [paper.id, paper.id];
  const selected = await resolvePassages({ paper_ids });
  assert.equal(selected.passages.length, 1);
  assert.equal(selected.passages[0].text, paper.abstract);
  const brief = await studentBrief({
    title: "Compare evidence",
    format: "assignment",
    paper_ids,
    claims: [{ id: "C1", text: paper.abstract.slice(0, 200) }],
  });
  const trace = brief.sections[0].trace!;
  assert.equal(trace.source_id, paper.id);
  assert.equal(
    verifyTrace({ trace, passages: selected.passages }).status,
    "matched",
  );
  await assert.rejects(resolvePassages({ paper_ids, passages: [] }));
  await assert.rejects(resolvePassages({ paper_ids: ["missing-id"] }));
  await assert.rejects(resolvePassages({}));
});
test("local exports contain editable slides, exact notes, cautions, gaps and references without overwriting", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("no network");
  });
  const dir = await mkdtemp(join(tmpdir(), "hub-student-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "input.json"),
    out = join(dir, "research.pptx"),
    md = join(dir, "brief.md");
  const input = {
    title: "Light & shade <practice>",
    format: "presentation",
    claims: [
      { id: "A", text: "The shaded rooms measured 25 degrees." },
      { id: "B", text: "Turbines reduced costs." },
    ],
    passages: [
      {
        text: "The shaded rooms measured 22 degrees.",
        tag: "[demo | Page 1]",
        page: 1,
        source_id: "demo",
      },
    ],
  };
  await writeFile(file, JSON.stringify(input));
  const brief = await studentBrief({ ...input, format: "presentation" });
  await exportStudent(file, out);
  const zip = await JSZip.loadAsync(await readFile(out));
  for (const part of Object.keys(zip.files).filter((f) => f.endsWith(".xml")))
    assert.equal(
      XMLValidator.validate(await zip.file(part)!.async("string")),
      true,
      part,
    );
  const slide = await zip.file("ppt/slides/slide2.xml")!.async("string");
  assert.match(slide, /\[S1\]/);
  assert.match(slide, /number mismatch/);
  assert.match(
    await zip.file("ppt/slides/slide3.xml")!.async("string"),
    /EVIDENCE GAP/,
  );
  assert.match(
    await zip.file("ppt/slides/slide5.xml")!.async("string"),
    /REFERENCES/,
  );
  const notes = await zip
    .file("ppt/notesSlides/notesSlide2.xml")!
    .async("string");
  assert(notes.includes(brief.sections[0].trace!.trace_id));
  assert(notes.includes(input.passages[0].text));
  await assert.rejects(exportStudent(file, out), { code: "EEXIST" });
  await writeFile(file, JSON.stringify({ ...input, format: "assignment" }));
  await assert.rejects(exportStudent(file, join(dir, "invalid.pptx")));
  await exportStudent(file, md);
  assert.match(await readFile(md, "utf8"), /Section 1/);
});
