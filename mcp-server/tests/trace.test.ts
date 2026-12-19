import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mapClaims, verifyTrace } from "../src/trace.js";
import { prepareStudy } from "../src/study.js";

const claims = [
  { id: "c1", text: "Wetland restoration reduced runoff by 32%." },
  { id: "c2", text: "Canopy density increased bird diversity." },
  { id: "c3", text: "Lunar basalt contains titanium." },
];
const source = {
  source_id: "doi:10.1234/wetland",
  title: "Wetland monitoring",
  url: "https://example.org/wetland",
  tag: "[10.1234/wetland | Results]",
  section: "Results",
};
const passages = [
  { ...source, text: "Canopy density increased bird diversity." },
  {
    ...source,
    text: "🌿 River café. Wetland restoration reduced runoff by 32% in Montréal.",
  },
  { tag: "[archive | Page 3]", page: 3, text: "Lunar phases affect tides." },
];

test("claim candidates preserve exact source slices, abstain and never fetch", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => {
    throw Error("Unexpected request");
  });
  const input = { claims, passages };
  const result = mapClaims(input);
  assert.deepEqual(result, mapClaims(input));
  assert.deepEqual(
    result.mappings.map((m) => m.claim),
    claims,
  );
  assert.deepEqual(
    result.mappings.map((m) => m.status),
    ["candidates", "candidates", "no_match"],
  );
  assert.deepEqual(result.mappings[2].candidates, []);
  for (const [i, passage] of [passages[1], passages[0]].entries()) {
    const { trace, matched_terms } = result.mappings[i].candidates[0];
    assert.ok(matched_terms.length >= 2);
    assert.deepEqual(trace.claim, claims[i]);
    assert.equal(trace.tag, source.tag);
    assert.equal(trace.source_id, source.source_id);
    assert.equal(
      trace.passage_sha256,
      createHash("sha256").update(passage.text).digest("hex"),
    );
    assert.ok(
      trace.start >= 0 &&
        trace.start < trace.end &&
        trace.end <= passage.text.length,
    );
    assert.equal(passage.text.slice(trace.start, trace.end), trace.quote);
    assert.match(trace.quote, i === 0 ? /runoff/ : /diversity/);
    assert.equal(
      verifyTrace({ trace, passages: [...passages].reverse() }).status,
      "matched",
    );
  }
  assert.equal(network.mock.callCount(), 0);
});

test("bounded windows preserve complete Unicode characters and deduplicate repeated inputs", () => {
  const text = "Wetland restoration ".padEnd(499, "x") + "🌿" + " downstream";
  const p = { ...source, text };
  const { candidates } = mapClaims({ claims, passages: [p, p] }).mappings[0];
  assert.equal(candidates.length, 1);
  const { trace } = candidates[0];
  assert.equal(trace.quote, text.slice(trace.start, trace.end));
  assert.equal(Buffer.from(trace.quote).toString("utf8"), trace.quote);
  assert.equal(verifyTrace({ trace, passages: [p] }).status, "matched");
});

test("trace identity binds the claim, attribution, position and whole passage", () => {
  const { trace } = mapClaims({ claims, passages }).mappings[0].candidates[0];
  for (const change of [
    { claim: claims[1] },
    { claim: { ...trace.claim, text: "An altered claim" } },
    { source_id: "different" },
    { section: "Methods" },
    { tag: "[another source]" },
    { title: "Wrong publication" },
    { url: "https://example.org/elsewhere" },
    { quote: trace.quote.replace("32", "31") },
    { end: trace.end - 1 },
    { passage_sha256: "a".repeat(64) },
  ]) {
    assert.equal(
      verifyTrace({ trace: { ...trace, ...change }, passages }).status,
      "trace_mismatch",
      JSON.stringify(change),
    );
  }
  assert.equal(verifyTrace({ trace, passages: [] }).status, "source_missing");
  assert.equal(
    verifyTrace({
      trace,
      passages: [{ ...passages[1], section: "Discussion" }],
    }).status,
    "source_missing",
  );
  assert.equal(
    verifyTrace({
      trace,
      passages: [{ ...passages[1], text: passages[1].text + " Revised." }],
    }).status,
    "passage_changed",
  );
});

test("opposing evidence stays a lead and flags numerical drift and negation", () => {
  const p = {
    tag: "[archive | Page 4]",
    page: 4,
    text: "Wetland restoration did not reduce runoff by 12%.",
  };
  const row = mapClaims({ claims: [claims[0]], passages: [p] }).mappings[0];
  assert.equal(row.status, "candidates");
  const { trace, cautions } = row.candidates[0];
  assert.equal(trace.source_id, p.tag);
  assert.equal(trace.page, 4);
  assert.ok(cautions.includes("negation"));
  assert.ok(cautions.includes("number_mismatch"));
  assert.equal(verifyTrace({ trace, passages: [p] }).status, "matched");
  const brief = prepareStudy({
    claims: [claims[0]],
    passages: [p],
    title: "Water",
    format: "assignment",
  });
  assert.deepEqual(brief.sections[0].cautions, cautions);
});

test("empty, excessive, duplicate and unsafe inputs", () => {
  assert.ok(
    mapClaims({ claims, passages: [] }).mappings.every(
      (m) => m.status === "no_match",
    ),
  );
  for (const change of [
    { claims: [] },
    { claims: [claims[0], { ...claims[1], id: "c1" }] },
    { claims: [{ id: "x", text: "x".repeat(501) }] },
    { passages: Array(61).fill(passages[0]) },
    { passages: [{ tag: "p", text: "a".repeat(2001) }] },
    { passages: [{ ...passages[0], url: "javascript:alert(1)" }] },
    { limit: 0 },
    { limit: 6 },
  ])
    assert.throws(() => mapClaims({ claims, passages, ...change }));
});

test("repeated source IDs cannot silently merge conflicting reference metadata", () => {
  assert.throws(
    () =>
      prepareStudy({
        title: "Wetlands",
        format: "assignment",
        claims,
        passages: [
          passages[0],
          { ...passages[1], url: "https://example.org/another-paper" },
        ],
      }),
    /Conflicting reference/,
  );
});

test("student sections retain evidence gaps, share references and escape source content", () => {
  const title = "Wetlands <img src=x>";
  const inputs = passages.map((p) => ({
    ...p,
    title: "[open](javascript:bad)",
  }));
  for (const format of ["presentation", "assignment"] as const) {
    const input = { title, format, claims, passages: inputs };
    const brief = prepareStudy(input);
    assert.deepEqual(brief, prepareStudy(input));
    assert.equal(brief.references.length, 1);
    assert.equal(brief.references[0].source_id, source.source_id);
    assert.deepEqual(
      brief.sections.map((s) => s.claim),
      claims,
    );
    for (const section of brief.sections.slice(0, 2)) {
      assert.ok(section.prompt);
      assert.equal(section.reference, brief.references[0].key);
      assert.ok(section.trace);
      assert.equal(
        verifyTrace({ trace: section.trace, passages: inputs }).status,
        "matched",
      );
      assert.ok(brief.markdown.includes(section.trace.trace_id));
    }
    assert.ok(!brief.sections[2].trace && !brief.sections[2].reference);
    assert.ok(brief.checklist.length);
    assert.match(brief.markdown, /Lunar basalt/);
    assert.doesNotMatch(brief.markdown, /<img|\[open\]\(javascript:/);
  }
});
