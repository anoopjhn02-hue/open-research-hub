import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { mapClaims } from "../src/trace.js";
import { planWorkspace } from "../src/workspace.js";
import { checkWorkspace } from "../src/workspace-check.js";
import { exportStudent } from "../src/student-export.js";
import { bundledPapers } from "../src/semantic.js";

const claims = [
  { id: "effect", text: "Wetland restoration reduced runoff by 40%." },
  { id: "gap", text: "Charging batteries accelerated corrosion." },
];
const passages = [
  {
    source_id: "demo",
    title: "River trial",
    tag: "[demo | Results]",
    text: "Wetland restoration did not reduce runoff by 18%.",
  },
];
const presentation = {
  title: "Practice <script>alert(1)</script>",
  format: "presentation" as const,
  claims,
  passages,
};
const assignment = { ...presentation, format: "assignment" as const };
const { trace } = mapClaims({ claims, passages }).mappings[0].candidates[0];
const audit = { claims, passages, traces: [trace] };

test("offline plans distinguish a contrary passage from a gap and preserve source wording", async (t) => {
  const net = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected request");
  });
  const result = await planWorkspace(presentation);
  assert.deepEqual(result, await planWorkspace(presentation));
  assert.equal(result.unit, "seconds");
  assert.equal(result.total, 300);
  assert.deepEqual(
    result.plan.map((row) => row.kind),
    ["opening", "claim", "claim", "closing"],
  );
  assert.deepEqual(
    result.plan.map((row) => row.physical_slide),
    [1, 2, 3, 4],
  );
  assert.equal(result.plan[1].reference_slide, 5);
  assert.equal(result.plan[2].reference_slide, undefined);
  assert.notEqual(result.plan[1].cue, result.plan[2].cue);
  assert.deepEqual(result.sections[0].trace, trace);
  assert.equal(result.sections[1].trace, undefined);
  assert.doesNotMatch(result.markdown, /<script>/);
  const review = await checkWorkspace(audit);
  assert.deepEqual(
    review.checks.map((c) => [c.claim_id, c.status]),
    [
      ["effect", "matched"],
      ["gap", "gap"],
    ],
  );
  for (const flag of ["number_mismatch", "negation"])
    assert.ok(review.checks[0].cautions.includes(flag));
  assert.ok(review.checks.every((c) => c.action.trim()));
  assert.equal(net.mock.callCount(), 0);
});

test("integer budgets include every timed or written task, even at the minimum with ten claims", async () => {
  assert.equal((await planWorkspace(assignment)).total, 1000);
  const ten = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    text: "An untested observation.",
  }));
  for (const [unit, total] of [
    ["words", 100],
    ["words", 1031],
    ["words", 20000],
    ["seconds", 60],
    ["seconds", 420],
    ["seconds", 7200],
  ] as const) {
    const words = unit === "words";
    const input = words
      ? { ...assignment, word_count: total }
      : { ...presentation, duration_minutes: total / 60 };
    const result = await planWorkspace({ ...input, claims: ten, passages: [] });
    assert.equal(result.unit, words ? "words" : "seconds");
    assert.equal(result.total, total);
    assert.equal(
      result.plan.reduce((n, row) => n + row.budget, 0),
      total,
    );
    assert.ok(
      result.plan.every(
        (row) =>
          Number.isInteger(row.budget) &&
          row.budget > 0 &&
          row.question.trim() &&
          row.cue.trim(),
      ),
    );
    assert.deepEqual(
      result.plan
        .filter((row) => row.kind === "claim")
        .map((row) => row.claim_id),
      ten.map((c) => c.id),
    );
    assert.equal(
      result.plan.some((row) => row.kind === "counterargument"),
      words,
    );
    if (words)
      assert.ok(result.plan.every((row) => row.physical_slide === undefined));
  }
});

test("wrong budget types, out-of-range values and ambiguous selections fail", async () => {
  for (const duration_minutes of [0, 1.25, 121])
    await assert.rejects(planWorkspace({ ...presentation, duration_minutes }));
  for (const word_count of [99, 100.5, 20001])
    await assert.rejects(planWorkspace({ ...assignment, word_count }));
  await assert.rejects(planWorkspace({ ...presentation, word_count: 300 }));
  await assert.rejects(planWorkspace({ ...assignment, duration_minutes: 3 }));
  await assert.rejects(checkWorkspace({ ...audit, paper_ids: ["other"] }));
  await assert.rejects(checkWorkspace({ ...audit, traces: [trace, trace] }));
  await assert.rejects(checkWorkspace({ ...audit, claims: [claims[1]] }));
});

test("saved traces expose changed claims, changed source context, missing sources and edits", async () => {
  const first = async (input: Parameters<typeof checkWorkspace>[0]) =>
    (await checkWorkspace(input)).checks[0].status;
  assert.equal(
    await first({
      ...audit,
      claims: [{ ...claims[0], text: "Revised claim." }],
    }),
    "claim_changed",
  );
  assert.equal(
    await first({
      ...audit,
      passages: [{ ...passages[0], text: passages[0].text + " More context." }],
    }),
    "passage_changed",
  );
  assert.equal(await first({ ...audit, passages: [] }), "source_missing");
  assert.equal(
    await first({ ...audit, traces: [{ ...trace, quote: "Edited." }] }),
    "trace_mismatch",
  );
  assert.equal(await first({ ...audit, traces: [] }), "gap");
});

test("bundled abstracts can be audited without contacting publishers", async (t) => {
  const net = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected request");
  });
  const paper = (await bundledPapers()).find(
    (p) => p.abstract && p.abstract.length > 120,
  )!;
  const selection = {
    paper_ids: [paper.id],
    claims: [{ id: "a", text: paper.abstract!.slice(0, 200) }],
  };
  const result = await planWorkspace({
    ...selection,
    title: "Practice",
    format: "assignment",
  });
  const saved = result.sections[0].trace!;
  assert.equal(saved.source_id, paper.id);
  assert.equal(
    (await checkWorkspace({ ...selection, traces: [saved] })).checks[0].status,
    "matched",
  );
  assert.equal(net.mock.callCount(), 0);
});

test("timed PowerPoint notes and reference pages follow physical slide order with repeated sources", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "hub-rehearsal-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const texts = [
    "Maple seedlings require shade.",
    "Coastal erosion displaced dunes.",
    "Insulation reduced heating costs.",
    "Telescopes recorded stellar flares.",
    "Orchids attracted pollinating insects.",
    "Volcanic rocks contain basalt.",
  ];
  const input = {
    ...presentation,
    duration_minutes: 7,
    claims: texts.map((text, i) => ({ text, id: String(i) })),
    passages: texts.map((text, i) => ({
      text,
      source_id: "study" + (i % 5),
      tag: "[study" + (i % 5) + " | Page " + (i + 1) + "]",
    })),
  };
  const result = await planWorkspace(input);
  assert.deepEqual(
    result.plan
      .filter((row) => row.kind === "claim")
      .map((row) => row.reference_slide),
    [9, 9, 9, 9, 10, 9],
  );
  const file = join(dir, "in.json"),
    out = join(dir, "out.pptx");
  await writeFile(file, JSON.stringify(input));
  await exportStudent(file, out);
  const zip = await JSZip.loadAsync(await readFile(out));
  assert.ok(zip.file("ppt/slides/slide10.xml"));
  assert.equal(zip.file("ppt/slides/slide11.xml"), null);
  for (const row of result.plan) {
    const notes = await zip
      .file("ppt/notesSlides/notesSlide" + row.physical_slide + ".xml")!
      .async("string");
    assert.ok(notes.includes(row.budget + " seconds"));
  }
});
