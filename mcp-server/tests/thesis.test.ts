import test from "node:test";
import assert from "node:assert/strict";
import { exploreTopics, frameQuestion } from "../src/framing.js";
import { planThesis } from "../src/thesis.js";
import { bundledPapers, words } from "../src/semantic.js";

const search = {
  query: "student learning",
  domain: "social-sciences" as const,
  limit: 10,
};
const focus = {
  topic: "worksheet use",
  unit: "math students",
  context: "evening classes",
};
const project = {
  question: "How do students use worksheets?",
  objectives: ["Identify barriers", "Compare formats"],
  method: "qualitative" as const,
  weeks: 13,
};

test("topic suggestions trace to distinct overlapping titles in the selected catalog", async (t) => {
  const net = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected network request");
  });
  const catalog = new Map((await bundledPapers()).map((p) => [p.id, p]));
  const found = await exploreTopics(search);
  assert.deepEqual(found, await exploreTopics(search));
  assert(found.papers.length > 1 && found.papers.length <= search.limit);
  for (const hit of found.papers) {
    const record = catalog.get(hit.id);
    assert(record);
    assert.equal(record.domain, search.domain);
    assert.equal(hit.title, record.title);
    assert.equal(hit.abstract_available, Boolean(record.abstract));
  }
  assert(found.directions.length > 0);
  for (const direction of found.directions) {
    assert(!["student", "students", "learning"].includes(direction.term));
    const ids = new Set(direction.paper_ids);
    assert(ids.size >= 2);
    assert.equal(ids.size, direction.paper_ids.length);
    assert(direction.query.trim());
    assert(words(direction.term).length);
    for (const id of ids) {
      const hit = found.papers.find((p) => p.id === id);
      assert(hit);
      assert.equal(hit.match, "term_overlap");
      for (const token of words(direction.term))
        assert(words(hit.title).includes(token));
    }
  }
  const unknown = await exploreTopics({ query: "zzxqvnnkkss" });
  assert.deepEqual(unknown.papers, []);
  assert.deepEqual(unknown.directions, []);
  assert.deepEqual(
    (await exploreTopics({ ...search, limit: 1 })).directions,
    [],
  );
  assert.equal(net.mock.callCount(), 0);
});

test("topic discovery rejects private index selectors and invalid bounds", async () => {
  for (const extra of [
    { index_name: "personal" },
    { collection: "personal" },
    { limit: 0 },
    { limit: 11 },
    { query: "  " },
  ]) {
    await assert.rejects(async () => exploreTopics({ ...search, ...extra }));
  }
});

test("questions use the stated scope and give comparable method tradeoffs", async () => {
  for (const aim of ["explore", "describe", "compare", "associate"] as const) {
    const extra =
      aim === "compare"
        ? { comparator: "day classes" }
        : aim === "associate"
          ? { outcome: "attendance" }
          : {};
    const result = await frameQuestion({ ...focus, aim, ...extra });
    for (const part of [...Object.values(focus), ...Object.values(extra)])
      assert(result.question.toLowerCase().includes(part));
    assert(new Set(result.methods.map((m) => m.method)).size >= 2);
    for (const m of result.methods)
      for (const field of [m.fit, m.data, m.skills, m.limitations])
        assert(String(field ?? "").trim());
  }
  for (const invalid of [
    { aim: "compare" },
    { aim: "associate" },
    { aim: "explore", comparator: "other" },
    { aim: "describe", unit: " " },
  ] as const) {
    await assert.rejects(async () => frameQuestion({ ...focus, ...invalid }));
  }
});

test("thesis schedule ends on the inclusive deadline with no gaps across leap days and year boundaries", async () => {
  const day = 86400000;
  const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  for (const [weeks, deadline, word_count] of [
    [6, "2024-02-29", 1000],
    [13, "2024-04-01", 12347],
    [104, "2026-01-01", 100000],
  ] as const) {
    const input = { ...project, weeks, deadline, word_count };
    const plan = await planThesis(input);
    assert.deepEqual(plan, await planThesis(input));
    let next = 1;
    const origin = Date.parse(deadline) - (weeks * 7 - 1) * day;
    for (const m of plan.milestones) {
      assert.equal(m.start_week, next);
      assert(Number.isInteger(m.end_week) && m.end_week >= next);
      assert.equal(m.start_date, date(origin + 7 * (next - 1) * day));
      assert.equal(m.end_date, date(origin + (m.end_week * 7 - 1) * day));
      assert(m.deliverable.trim());
      next = m.end_week + 1;
    }
    assert.equal(next, weeks + 1);
    assert.equal(plan.milestones.at(-1)?.end_date, deadline);
    assert(
      plan.chapters.every(
        (c) => Number.isInteger(c.words) && (c.words ?? 0) > 0,
      ),
    );
    assert.equal(
      plan.chapters.reduce((sum, c) => sum + (c.words ?? 0), 0),
      word_count,
    );
  }
});

test("plans remain editable, method-specific and safe to render without invented dates", async () => {
  const plain = await planThesis(project);
  const review = await planThesis({ ...project, method: "review" });
  assert.notDeepEqual(plain.proposal, review.proposal);
  assert(plain.proposal.length && plain.chapters.length);
  assert.equal(
    new Set(plain.chapters.map((c) => c.title)).size,
    plain.chapters.length,
  );
  assert(
    plain.milestones.every(
      (m) => m.start_date === undefined && m.end_date === undefined,
    ),
  );
  assert(plain.chapters.every((c) => c.words === undefined));
  assert.match(plain.markdown, /permission|ethic|approval/i);
  assert.match(plain.markdown, /feedback|supervisor|advisor/i);
  const hostile = await planThesis({
    ...project,
    question: "<script>malicious()</script>\n# Spoof",
    objectives: ["![img](https://example.org/x)"],
  });
  assert.doesNotMatch(hostile.markdown, /<script>|^# Spoof|!\[img\]\(/m);
});

test("invalid dates, duplicated objectives, unknown fields and out-of-range budgets fail", async () => {
  for (const extra of [
    { deadline: "2023-02-29" },
    { deadline: "2024-04-31" },
    { deadline: "2024-1-1" },
    { deadline: "2024-01-01T00:00:00Z" },
    { weeks: 5 },
    { weeks: 105 },
    { weeks: 6.5 },
    { word_count: 999 },
    { word_count: 100001 },
    { objectives: [] },
    { objectives: ["Analyze", "Analyze"] },
    { objectives: ["a", "b", "c", "d", "e", "f"] },
    { question: " " },
    { save: true },
  ])
    await assert.rejects(async () => planThesis({ ...project, ...extra }));
});
