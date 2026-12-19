import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCitations } from "../src/styles.js";
import { bundledPapers } from "../src/semantic.js";
const last = {
  id: "z",
  title: "Urban habitats",
  authors: [{ family: "Zhang", given: "Li" }],
  year: 2022,
  venue: "Ecology Letters",
  volume: "14",
  issue: "3",
  pages: "34-48",
  doi: "https://doi.org/10.1234/habitat",
};
const first = {
  ...last,
  id: "a",
  title: "Water retention",
  authors: [{ family: "Adams", given: "Alex" }],
  year: 2020,
  doi: "10.1234/water",
};
const items = [last, first];
test("APA and MLA alphabetize the bibliography without losing in-text attribution", async (t) => {
  const net = t.mock.method(globalThis, "fetch", () => {
    throw Error("unexpected network");
  });
  for (const style of ["apa", "mla"] as const) {
    const report = await formatCitations({ style, items });
    assert.deepEqual(report.bibliography_ids, ["a", "z"]);
    assert.match(report.bibliography[0], /^Adams,/);
    assert.match(report.bibliography[1], /^Zhang,/);
    assert.equal(
      report.citations.find((c) => c.id === "z")!.in_text,
      style === "apa" ? "(Zhang, 2022)" : "(Zhang)",
    );
    assert.match(
      report.bibliography[1],
      style === "apa"
        ? /Zhang, L\. \(2022\)\./
        : /Zhang, Li\. .Urban Habitats\./,
    );
    assert.equal(report.bibliography[1].match(/10\.1234\/habitat/g)?.length, 1);
    assert.doesNotMatch(report.bibliography[1], /doi\.org\/https/);
    assert.match(report.bibliography[1], /34[–-]48/);
  }
  assert.equal(net.mock.callCount(), 0);
});
test("IEEE numbering follows input order and resets per call", async () => {
  const run = () => formatCitations({ style: "ieee", items });
  const report = await run();
  assert.deepEqual(report.bibliography_ids, ["z", "a"]);
  assert.deepEqual(
    report.citations.map((c) => c.in_text),
    ["[1]", "[2]"],
  );
  assert.match(report.bibliography[0], /L\. Zhang/);
  assert.match(report.bibliography[1], /A\. Adams/);
  const swapped = await formatCitations({
    style: "ieee",
    items: [first, last],
  });
  assert.equal(swapped.citations.find((c) => c.id === "a")?.in_text, "[1]");
  assert.deepEqual(report, await run());
});
test("metadata gaps, organizations, compound surnames and same-year disambiguation", async () => {
  const report = await formatCitations({
    style: "apa",
    items: [
      {
        id: "org",
        title: "Field survey",
        authors: [{ literal: "Urban Habitat Council" }],
      },
      { id: "anon", title: "Background summary" },
    ],
  });
  assert.ok(report.citations.every((c) => c.warnings.length > 0));
  assert.match(report.bibliography.join(" "), /Urban Habitat Council/);
  assert.match(report.bibliography.join(" "), /n\.d\./);
  assert.doesNotMatch(
    report.bibliography.join(" "),
    /undefined|1970|Anonymous/,
  );
  const same = await formatCitations({
    style: "apa",
    items: items.map((item) => ({
      ...item,
      authors: [{ family: "García Pérez", given: "Luz" }],
      year: 2020,
    })),
  });
  assert.deepEqual(
    new Set(same.citations.map((c) => c.in_text)),
    new Set(["(García Pérez, 2020a)", "(García Pérez, 2020b)"]),
  );
});
test("styles reject untrusted markup, remote styles and ambiguous identifiers", async (t) => {
  const net = t.mock.method(globalThis, "fetch", () => {
    throw Error("unexpected network");
  });
  for (const bad of [
    { items: [] },
    { items: [last, last] },
    { items: [last, { ...last, id: "other", doi: "10.1234/habitat" }] },
    { items: [{ ...last, title: "<script>alert(1)</script>" }] },
    { items: [{ ...last, url: "javascript:alert(1)" }] },
    { items, style: "https://example.org/style.csl" },
    { items, paper_ids: ["x"] },
    { paper_ids: ["missing-paper"] },
    {},
  ])
    await assert.rejects(async () =>
      formatCitations({ style: "apa", ...bad } as never),
    );
  assert.equal(net.mock.callCount(), 0);
});
test("bundled display names survive unchanged with warnings", async () => {
  const doc = (await bundledPapers()).find(
    (p) =>
      p.authors?.length === 1 && /^[A-Za-z]+ [A-Za-z]+$/.test(p.authors[0]),
  )!;
  const report = await formatCitations({ style: "apa", paper_ids: [doc.id] });
  assert.equal(report.citations[0].id, doc.id);
  assert.ok(report.citations[0].warnings.length);
  assert.ok(report.bibliography[0].includes(doc.authors[0]));
});
