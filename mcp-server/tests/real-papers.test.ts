import assert from "node:assert/strict";
import { test } from "node:test";
import {
  citationSchema,
  compareMetadata,
  verifyCitation,
} from "../src/citation.js";
import { paper } from "../src/clients.js";
import { createHybrid } from "../src/hybrid.js";
import { prepareStudy } from "../src/study.js";
import { verifyTrace } from "../src/trace.js";

// Public title and short abstract excerpts from snapshot d11957a.
// Publisher and Crossref author/year checked 2026-12-19. No live queries in CI.
// Claims are paraphrases. Deliberately edited controls are never source text.
const cases = [
  {
    doi: "10.1007/s44270-026-00044-y",
    title:
      "Microstructure and mechanical properties of laser deposition repairing ZM5 magnesium alloy in the aerospace field",
    url: "https://link.springer.com/article/10.1007/s44270-026-00044-y",
    author: "Junzhen Yi",
    query: "microhardness magnesium",
    excerpt:
      "The microhardness of the repaired zone is increased by 27% compared with the base material.",
    claim:
      "Repaired zone microhardness increased by 27% compared with base material.",
    value: "27%",
  },
  {
    doi: "10.3390/buildings16245058",
    title:
      "Alkali-Activated Slag Mortars with Iron Ore Tailings for Sustainable 3D Concrete Printing: One-Part vs. Two-Part Activation",
    url: "https://www.mdpi.com/2075-5309/16/24/5058",
    author: "Rafaela K. R. Silva",
    query: "mortar tailings",
    excerpt:
      "A two-part mix containing 50% OM as a binder demonstrated superior buildability",
    claim: "The two-part mix used 50% OM as a binder.",
    value: "50%",
  },
  {
    doi: "10.1038/s41467-026-81148-6",
    title: "Temporal shifts in human perception of automated vehicles",
    url: "https://www.nature.com/articles/s41467-026-81148-6",
    author: "Peidong Mei",
    query: "vignette automated vehicles",
    excerpt:
      "In eight vignette studies in the US and China (2022–2023, N = 5,358), we examine participant judgements",
    claim: "Vignette studies in the US and China included 5,358 participants.",
    value: "5,358",
  },
  {
    doi: "10.3390/jrfm19121027",
    title:
      "Self-Reported Financial Strain, Household Debt and Informal Borrowing in Uzbekistan: Survey Evidence Before the Social Insurance Reform",
    url: "https://www.mdpi.com/1911-8074/19/12/1027",
    author: "Nuriddin Javliev",
    query: "survey Uzbekistan",
    excerpt: "Using a survey of 1113 adults conducted in April–June 2024",
    claim: "The survey included 1113 adults.",
    value: "1113",
  },
];
const search = createHybrid(
  cases.map((c) =>
    paper(
      {
        doi: c.doi,
        title: c.title,
        link: c.url,
        authors: [c.author],
        abstract: c.excerpt,
        source: "publisher",
      },
      "fixture",
    ),
  ),
);

for (const c of cases) {
  test("offline search, presentation and evidence controls " + c.doi, () => {
    const [hit] = search({ query: c.query, limit: 1 }).results;
    assert.equal(hit.id, "doi:" + c.doi);
    const passage = {
      source_id: hit.id,
      title: hit.title,
      url: hit.source,
      tag: "[" + c.doi + " | Abstract]",
      text: c.excerpt,
    };
    function section(text: string) {
      return prepareStudy({
        title: "Public paper exercise",
        format: "presentation",
        claims: [{ id: "A", text }],
        passages: [passage],
      }).sections[0];
    }
    if (c.doi === "10.1038/s41467-026-81148-6") {
      // With only this short excerpt the title-based paraphrase has too
      // little lexical overlap. A missing trace must stay visible.
      const sparse = section(
        "The automated vehicle vignette studies included 5,358 participants.",
      );
      assert.equal(sparse.trace, undefined);
      assert.match(sparse.prompt, /no matching evidence/i);
    }
    const { trace, cautions } = section(c.claim);
    assert(trace);
    assert.equal(trace.quote, c.excerpt);
    assert.deepEqual(cautions, []);
    assert.equal(verifyTrace({ trace, passages: [passage] }).status, "matched");
    assert.equal(
      verifyTrace({
        trace,
        passages: [{ ...passage, text: passage.text + " Edited." }],
      }).status,
      "passage_changed",
    );
    assert.equal(verifyTrace({ trace, passages: [] }).status, "source_missing");
    assert(
      section(c.claim.replace(c.value, "9999")).cautions.includes(
        "number_mismatch",
      ),
    );
    assert(
      section("It is not true that " + c.claim).cautions.includes("negation"),
    );
  });
  test("offline registry metadata controls " + c.doi, () => {
    const record = {
      registry: "Crossref",
      url: "https://api.crossref.org/works/" + c.doi,
      status: "found" as const,
      data: { title: c.title, years: [2026], first_author_full: c.author },
    };
    const input = citationSchema.parse({
      doi: c.doi,
      title: c.title,
      first_author_full: c.author,
      year: 2026,
    });
    assert.equal(
      compareMetadata(input, [record]).status,
      "supplied_fields_match",
    );
    assert.equal(
      compareMetadata({ ...input, year: 1900 }, [record]).status,
      "metadata_mismatch",
    );
    assert.equal(
      compareMetadata(input, [
        { ...record, status: "unavailable", data: undefined },
      ]).status,
      "unavailable",
    );
  });
}

test("a matching surname hides the snapshot author discrepancy", async (t) => {
  const doi = cases[1].doi;
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      message: {
        DOI: doi,
        author: [{ given: "Rafaela K. R.", family: "Silva" }],
      },
    }),
  );
  const result = await verifyCitation({
    doi,
    first_author_family: "Silva",
    first_author_full: "Rodolfo Prado da Silva",
  });
  assert.equal(result.status, "metadata_mismatch");
  assert.deepEqual(
    result.checks.map((c) => c.status),
    ["match", "mismatch"],
  );
  assert.equal(result.checks[1].actual, cases[1].author);
});

test("DataCite full names require both structured fields", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("crossref")) return new Response("", { status: 404 });
    const id = url.split("/dois/")[1];
    const creator = id.endsWith("partial")
      ? { name: "Example, Ada", familyName: "Example" }
      : { givenName: "Ada", familyName: "Example" };
    return Response.json({ data: { id, attributes: { creators: [creator] } } });
  });
  for (const key of ["both", "partial"]) {
    const r = await verifyCitation({
      doi: "10.1234/" + key,
      first_author_full: "Ada Example",
    });
    assert.equal(r.checks[0].status, key === "both" ? "match" : "unknown");
  }
});
