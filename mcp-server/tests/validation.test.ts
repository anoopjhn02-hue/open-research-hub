import test from "node:test";
import assert from "node:assert/strict";
import {
  changes,
  computeReport,
  validation,
  publicReport,
} from "../src/validation.js";
import { rankingMetrics } from "../src/benchmark.js";
test("case-level benchmark drift requires review even with equal aggregate scores", async () => {
  const result = await computeReport();
  assert.deepEqual(changes(result), []);
  assert.equal(result.citation.correct, 13);
  assert.equal(result.citation.total, 13);
  result.citation.cases[0].observed = "different";
  assert.deepEqual(changes(result), ["citation"]);
  assert.deepEqual(changes({ ...result, fixture_sha256: "modified" }), [
    "fixture_sha256",
    "citation",
  ]);
});
test("compact response excludes cases and historic report retains misses", async () => {
  const compact = await validation({});
  assert.equal(compact.matches_baseline, true);
  assert.equal(compact.citation.cases, undefined);
  assert.equal(compact.retrieval?.cases, undefined);
  assert.equal(
    (await validation({ include_cases: true })).citation.cases.length,
    13,
  );
  assert.equal(publicReport.hub.at_10.missed, 69);
  assert.equal(publicReport.positive_pairs, 339);
  const scores = [["a"], []].map((arr) => rankingMetrics(arr, ["a"]).ndcg!);
  assert.equal((scores[0] + scores[1]) / 2, 0.5);
});
