import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyze, review } from "../src/review.js";
import { bundledPapers } from "../src/semantic.js";
import { save } from "../src/personal.js";
const docs = [
  {
    id: "a",
    doi: "10.1234/X",
    title: "Rural climate survey",
    abstract:
      "We used interviews. Results showed differences. Future work should compare sites.",
    year: 2020,
  },
  {
    id: "b",
    title: "Urban climate survey",
    abstract: "Survey in cities.",
    year: 2021,
  },
  {
    id: "c",
    title: "Urban climate change",
    abstract: "We observed differences.",
    year: 2022,
  },
  { id: "d", title: "Coastal climate study", year: 2023 },
];
const query = "climate";
test("screening counts, normalized DOI, dates, phrases and traceable excerpts", () => {
  const out = analyze(
    [
      ...docs,
      { ...docs[0], id: "duplicate", doi: "https://doi.org/10.1234/x" },
      { id: "unknown", title: "climate" },
      { id: "x", title: "microclimate", year: 2022 },
    ],
    { query, year_from: 2020, exclude: ["urban climate"], themes: ["rural"] },
  );
  assert.deepEqual(out.screening.excluded, {
    domain: 0,
    year: 1,
    duplicate: 1,
    query: 1,
    excluded_phrase: 2,
  });
  assert.equal(out.screening.title_only, 1);
  assert("evidence" in out && out.evidence);
  assert.equal(out.evidence[0].method_excerpt, "We used interviews.");
  assert.equal(out.evidence[0].result_excerpt, "Results showed differences.");
  assert.equal(out.evidence[1].result_excerpt, undefined);
  assert.match(out.overview!, /\[a\]/);
});
test("coverage is computed before pagination and signals cite the original record", () => {
  const out = analyze(
    docs,
    { query, themes: ["urban", "coastal", "rural", "arctic"], limit: 1 },
    true,
  );
  assert("cells" in out && out.cells);
  assert.deepEqual(
    out.cells.map((c) => c.label),
    ["multiple_records", "check_title_only", "single_record", "unobserved"],
  );
  assert.equal(out.author_cues![0].id, "a");
  assert.equal(out.candidates!.length, 1);
  const cross = analyze(
    docs,
    { query, themes: ["survey"], contexts: ["rural", "urban"] },
    true,
  );
  assert.deepEqual(
    cross.cells?.map((c) => c.examples),
    [["a"], ["b"]],
  );
});
test("small and empty corpora cannot produce sparse-cell claims", () => {
  for (const subset of [[], docs.slice(0, 2), docs.slice(3)]) {
    const result = analyze(subset, { query, themes: ["absent"] }, true);
    assert.equal(result.candidates?.length, 0);
    assert.equal(result.cells?.[0].label, "insufficient_abstracts");
  }
  assert.throws(() => analyze(docs, {}));
  assert.throws(() => analyze(docs, { query, year_from: 2025, year_to: 2001 }));
  assert.throws(() => analyze(docs, { query: "the" }));
});
test("recurring phrases, keyword filters, tags and stable paging", () => {
  const rows = docs.map((d) => ({
    ...d,
    title: "Machine learning forecasting " + d.title,
  }));
  const first = analyze(rows, { query: "forecasting", limit: 1 });
  assert(first.protocol.themes.includes("machine learning"));
  assert.equal(first.next_offset, 1);
  assert.notEqual(
    first.evidence?.[0].id,
    analyze(rows, { query: "forecasting", offset: 1 }).evidence?.[0].id,
  );
});
test("offline collection reviews use exact DOI abstracts without notes or other collections", async () => {
  const dir = mkdtempSync(join(tmpdir(), "review-"));
  const original = globalThis.fetch;
  process.env.RESEARCH_HUB_HOME = dir;
  try {
    globalThis.fetch = async () => {
      throw Error("no network");
    };
    const sample = (await bundledPapers()).find((x) => x.doi && x.abstract);
    assert(sample);
    await save([{ title: sample.title, doi: sample.doi }], {
      collection: "A",
      note: "secret note",
    });
    await save([{ title: "other record", doi: "10.1234/x" }], {
      collection: "B",
    });
    const output = await review({ collection: "A" });
    assert.equal(output.screening.with_abstract, 1);
    assert.equal(output.screening.examined, 1);
    assert(!JSON.stringify(output).includes("secret note"));
  } finally {
    globalThis.fetch = original;
    rmSync(dir, { recursive: true, force: true });
  }
});
