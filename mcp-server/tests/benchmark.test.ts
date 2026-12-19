import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import fixture from "../src/benchmark-cases.json" with { type: "json" };
import {
  validateFixture,
  binaryMetrics,
  rankingMetrics,
  runBenchmark,
} from "../src/benchmark.js";
import { checklist, studyDesign } from "../src/quality.js";

test("frozen fixtures have unambiguous IDs, applicable criteria and valid locators", () => {
  const docs = new Set(fixture.documents.map((d) => d.id));
  assert.equal(docs.size, fixture.documents.length);
  const ids = [
    ...fixture.retrieval,
    ...fixture.screening,
    ...fixture.quality,
  ].map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const row of [...fixture.retrieval, ...fixture.screening]) {
    const labels = "relevant" in row ? row.relevant : row.included;
    assert.equal(new Set(labels).size, labels.length);
    for (const label of labels) assert(docs.has(label));
  }
  assert.deepEqual(
    new Set(fixture.quality.map((c) => c.study_design)),
    new Set(studyDesign.options),
  );
  for (const row of fixture.quality) {
    const rubric = checklist({
      study_design: studyDesign.parse(row.study_design),
    });
    assert(rubric.criteria.some((c) => c.id === row.criterion));
    if (row.paragraph !== null) {
      assert(
        Number.isInteger(row.paragraph) &&
          row.paragraph > 0 &&
          row.paragraph <=
            row.text.split("\n").filter((s) => s.trim() && !s.startsWith("#"))
              .length,
      );
      assert.equal(typeof row.negated, "boolean");
    }
  }
});
test("retrieval metrics count misses, cutoffs and duplicate slots", () => {
  const a = rankingMetrics(["x", "a", "a", "b"], ["a", "b"], 3);
  assert.equal(a.recall, 0.5);
  assert.equal(a.reciprocal_rank, 0.5);
  assert.equal(a.precision, 1 / 3);
  assert(Math.abs(a.ndcg! - 1 / Math.log2(3) / (1 + 1 / Math.log2(3))) < 1e-10);
  const empty = rankingMetrics([], ["a"], 3);
  assert.equal(empty.recall, 0);
  assert.equal(empty.reciprocal_rank, 0);
  assert.equal(empty.ndcg, 0);
  assert.throws(() => rankingMetrics([], ["a"], 0));
});
test("binary metrics distinguish false positives and misses and avoid invalid denominators", () => {
  const m = binaryMetrics(
    [true, true, true, false, false],
    [true, false, false, true, false],
  );
  assert.deepEqual([m.tp, m.fp, m.fn, m.tn], [1, 1, 2, 1]);
  assert.equal(m.recall, 1 / 3);
  assert.equal(m.precision, 0.5);
  assert.equal(m.accuracy, 0.4);
  assert.equal(m.f1, 0.4);
  assert.equal(binaryMetrics([false], [false]).recall, null);
  assert.equal(binaryMetrics([true], [false]).precision, null);
  assert.equal(binaryMetrics([], []).accuracy, null);
  assert.throws(() => binaryMetrics([true], []));
});
test("offline run is deterministic, isolated and counts every fixture", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-bench-"));
  const home = process.env.RESEARCH_HUB_HOME;
  process.env.RESEARCH_HUB_HOME = dir;
  t.after(() => {
    if (home === undefined) delete process.env.RESEARCH_HUB_HOME;
    else process.env.RESEARCH_HUB_HOME = home;
    rmSync(dir, { recursive: true, force: true });
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    throw Error("Unexpected network");
  });
  const report = await runBenchmark({ include_cases: true });
  assert.deepEqual(await runBenchmark({ include_cases: true }), report);
  assert.equal(
    report.fixture_sha256,
    createHash("sha256").update(JSON.stringify(fixture)).digest("hex"),
  );
  assert.equal(
    report.retrieval?.judged_queries,
    fixture.retrieval.filter((q) => q.relevant.length).length,
  );
  assert.equal(
    report.retrieval?.abstention.total,
    fixture.retrieval.filter((q) => !q.relevant.length).length,
  );
  assert.equal(report.retrieval?.cases?.length, fixture.retrieval.length);
  assert.equal(report.quality?.cases?.length, fixture.quality.length);
  assert.equal(report.screening?.cases?.length, fixture.screening.length);
  const direct = await runBenchmark({ suite: "quality" });
  assert(!direct.retrieval && !direct.screening && !direct.quality?.cases);
  assert.deepEqual(direct.quality?.cue, report.quality?.cue);
  assert.equal(calls, 0);
  assert.deepEqual(readdirSync(dir), []);
});
test("validator rejects impossible labels instead of inflating scores", () => {
  const { documents, retrieval, quality } = fixture;
  assert.throws(() =>
    validateFixture({ ...fixture, documents: [...documents, documents[0]] }),
  );
  for (const relevant of [["missing"], ["c1", "c1"], ["e1"]]) {
    assert.throws(() =>
      validateFixture({
        ...fixture,
        retrieval: [{ ...retrieval[0], domain: "computer-science", relevant }],
      }),
    );
  }
  for (const change of [
    { paragraph: 12 },
    { paragraph: null, negated: true },
    { criterion: "invented" },
  ]) {
    assert.throws(() =>
      validateFixture({ ...fixture, quality: [{ ...quality[0], ...change }] }),
    );
  }
});
