import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareViva, createFlashcards } from "../src/learning.js";
import { verifyTrace } from "../src/trace.js";
import { bundledPapers } from "../src/semantic.js";

const claims = [
  { id: "metric", text: "Shade increased maple height by 45%." },
  { id: "gap", text: "Voltage spikes shorten capacitor life." },
];
const passages = [
  {
    source_id: "saplings",
    tag: "[saplings | Results]",
    text: "Shade did not increase maple height by 30% at the fenced plot.",
  },
];
const practice = { claims, passages };
test("viva questions precede evidence and carry no score", async (t) => {
  const net = t.mock.method(globalThis, "fetch", () => {
    throw Error("Unexpected request");
  });
  const quiz = await prepareViva(practice);
  assert.deepEqual(quiz, await prepareViva({ ...practice, reveal: false }));
  assert.equal(quiz.hints, undefined);
  assert.doesNotMatch(
    JSON.stringify(quiz),
    /fenced plot|30%|saplings|trace_id|"score"/,
  );
  assert.deepEqual(quiz.gaps, ["gap"]);
  assert.deepEqual(
    new Set(quiz.questions.map((q) => q.claim_id)),
    new Set(["metric", "gap"]),
  );
  for (const q of quiz.questions) {
    assert.ok(q.question.trim());
    assert.ok(q.follow_up.trim());
  }
  const reveal = await prepareViva({ ...practice, reveal: true });
  assert.deepEqual(reveal.questions, quiz.questions);
  const hint = reveal.hints!.find((h) => h.claim_id === "metric")!;
  assert.equal(verifyTrace({ trace: hint.trace!, passages }).status, "matched");
  assert.equal(hint.trace!.quote, passages[0].text);
  assert.ok(
    hint.cautions.includes("negation") &&
      hint.cautions.includes("number_mismatch"),
  );
  assert.ok(!reveal.hints!.find((h) => h.claim_id === "gap")?.trace);
  assert.equal(net.mock.callCount(), 0);
});
test("cards separate unresolved claims and preserve traceable counterevidence", async (t) => {
  const net = t.mock.method(globalThis, "fetch", () => {
    throw Error("Unexpected request");
  });
  const deck = await createFlashcards(practice);
  assert.deepEqual(deck, await createFlashcards(practice));
  assert.deepEqual(deck.gaps, ["gap"]);
  assert.equal(deck.cards.length, 1);
  const card = deck.cards[0];
  assert.equal(verifyTrace({ trace: card.trace, passages }).status, "matched");
  assert.ok(
    card.cautions.includes("negation") &&
      card.cautions.includes("number_mismatch"),
  );
  assert.ok(card.back.includes(card.trace.tag));
  assert.ok(card.back.includes(card.trace.quote));
  assert.doesNotMatch(card.front, /fenced plot/);
  assert.doesNotMatch(deck.anki_tsv, /capacitor/);
  const empty = await createFlashcards({ claims, passages: [] });
  assert.deepEqual(empty.cards, []);
  assert.equal(empty.gaps.length, 2);
  assert.equal(net.mock.callCount(), 0);
});
test("Anki Basic TSV keeps first fields unique and prevents injected rows or formulas", async () => {
  const text =
    '=SUM(1)\t"Canopy"\n#separator:Comma <b>limits</b> maple growth.';
  const hostile = {
    claims: [
      { id: "a", text },
      { id: "b", text },
    ],
    passages: [
      { tag: "+sheet", text: '@plot "Canopy"\tlimits maple growth.\n=other' },
    ],
  };
  const result = await createFlashcards(hostile);
  const lines = result.anki_tsv.trimEnd().split(/\r?\n/);
  assert.ok(lines.includes("#separator:Tab") && lines.includes("#html:false"));
  const fields = lines
    .filter((s) => !s.startsWith("#"))
    .map((s) => s.split("\t"));
  assert.equal(fields.length, 2);
  const decode = (field: string) => {
    if (!field.startsWith('"')) return field;
    assert.match(field, /^"(?:[^"]|"")*"$/);
    return field.slice(1, -1).replaceAll('""', '"');
  };
  assert.deepEqual(
    fields.map((row) => row.map(decode)),
    result.cards.map(({ front, back }) =>
      [front, back].map((value) => value.replace(/[\n\t]/g, " ")),
    ),
  );
  assert.equal(new Set(fields.map((r) => r[0])).size, 2);
  assert.equal(new Set(result.cards.map((c) => c.id)).size, 2);
  for (const row of fields) {
    assert.equal(row.length, 2);
    for (const value of row) {
      assert.ok(value.trim());
      assert.doesNotMatch(value, /^\s*[=+@-]/);
    }
  }
  const remapped = await createFlashcards({
    ...hostile,
    passages: [{ ...hostile.passages[0], tag: "[another paper]" }],
  });
  assert.notEqual(remapped.cards[0].front, result.cards[0].front);
});
test("student tools preserve explicit source selection and input bounds", async () => {
  for (const run of [prepareViva, createFlashcards]) {
    await assert.rejects(async () => run({ ...practice, paper_ids: ["demo"] }));
    await assert.rejects(async () =>
      run({ claims, paper_ids: ["missing-id"] }),
    );
    await assert.rejects(async () =>
      run({ ...practice, claims: [claims[0], claims[0]] }),
    );
  }
  const p = (await bundledPapers()).find((p) => p.abstract?.length > 120)!;
  const deck = await createFlashcards({
    claims: [{ id: "C1", text: p.abstract.slice(0, 200) }],
    paper_ids: [p.id],
  });
  assert.equal(deck.cards[0].trace.source_id, p.id);
  assert.ok(p.abstract.includes(deck.cards[0].trace.quote));
});
