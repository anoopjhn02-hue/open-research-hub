import assert from "node:assert/strict";
import { test } from "node:test";
import { inspect, bio, jats, analyzeText } from "../src/fulltext.js";
import { verifyCitation } from "../src/citation.js";
const identifier = "PMC9876";
const xml =
  '<article><front><article-meta><article-id pub-id-type="pmcid">9876</article-id><article-id pub-id-type="doi">10.1234/body</article-id><abstract><p>Abstract only.</p></abstract></article-meta></front><body><sec><title>Results</title><p>More <italic>citations</italic> here.</p></sec><sec><title>Discussion</title><p>Limitations include bias.</p></sec></body><back><ref-list>Excluded</ref-list></back></article>';
test("JATS verifies identity and excludes abstract and back matter", () => {
  const data = jats(xml, identifier, "10.1234/body");
  assert.deepEqual(
    data.blocks.map((b) => b.section),
    ["Results", "Discussion"],
  );
  assert.equal(data.blocks[0].text, "More citations here.");
  assert.throws(() => jats(xml, identifier, "10.1234/other"));
  assert.throws(() => jats(xml, "PMC123"));
});
test("BioC rejects wrong records and skips non-body passages", () => {
  const data = [
    {
      documents: [
        {
          id: "9876",
          passages: ["TITLE", "ABSTRACT", "RESULTS", "FIG", "REF"].map(
            (section_type) => ({
              infons: { section_type },
              text: "Some text.",
            }),
          ),
        },
      ],
    },
  ];
  assert.equal(bio(data, identifier).blocks.length, 1);
  assert.throws(() => bio(data, "PMC2"));
});
test("query scoring and whitespace-normalized quote checks are independent", () => {
  const out = inspect(jats(xml, identifier).blocks, {
    identifier,
    query: "citations",
    quote: "Limitations   include bias.",
  });
  assert.equal(out.passages[0].paragraph, 1);
  assert.equal(out.quotation?.match?.paragraph, 2);
  assert.equal(out.limitation_cues.length, 1);
  assert.equal(
    inspect(jats(xml, identifier).blocks, {
      identifier,
      section: "results",
      quote: "Limitations include bias.",
    }).quotation?.status,
    "not_located",
  );
});
test("no abstract fallback, DOI resolution requires exact OA records", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      resultList: {
        result: [
          { doi: "10.1234/other", pmcid: identifier, isOpenAccess: "Y" },
        ],
      },
    }),
  );
  await assert.rejects(
    analyzeText({ identifier: "10.1234/resolve" }),
    /No confirmed/,
  );
  await assert.rejects(analyzeText({ identifier: "https://example.org" }));
});
test("Crossref print and online years, direction of reference and body match", async (t) => {
  const doi = "10.1234/body";
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("/search?"))
      return Response.json({
        resultList: { result: [{ doi, pmcid: identifier, isOpenAccess: "Y" }] },
      });
    if (url.includes("ncbi")) return new Response("", { status: 503 });
    if (url.includes("fullTextXML")) return new Response(xml);
    if (url.endsWith("parent"))
      return Response.json({
        message: { DOI: "10.1234/parent", reference: [{ DOI: doi }] },
      });
    return Response.json({
      message: {
        DOI: doi,
        title: ["Test title."],
        author: [{ family: "Smith" }],
        "published-online": { "date-parts": [[2022]] },
        "published-print": { "date-parts": [[2023]] },
      },
    });
  });
  const result = await verifyCitation({
    doi: "https://doi.org/10.1234/BODY",
    title: "Test Title",
    year: 2023,
    first_author_family: "Smith",
    citing_doi: "10.1234/parent",
    quote: "More citations here.",
  });
  assert.equal(result.status, "supplied_fields_match");
  assert.equal(result.reference?.status, "listed");
  assert.equal(result.quotation?.status, "located");
  assert.equal(
    (await verifyCitation({ doi, year: 2022 })).status,
    "supplied_fields_match",
  );
  assert.equal(
    (await verifyCitation({ doi, title: "Wrong paper" })).status,
    "metadata_mismatch",
  );
  assert.equal(
    (await verifyCitation({ doi, venue: "Unknown" })).status,
    "incomplete",
  );
});
test("DataCite fallback, unavailable and not found remain distinct", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("offline")) return new Response("", { status: 503 });
    if (url.includes("datacite") && url.endsWith("dataset"))
      return Response.json({
        data: {
          id: "10.1234/dataset",
          attributes: { titles: [{ title: "Dataset" }], publicationYear: 2022 },
        },
      });
    if (url.endsWith("wrong") && url.includes("crossref"))
      return Response.json({ message: { DOI: "10.1234/another" } });
    return new Response("", { status: 404 });
  });
  assert.equal(
    (await verifyCitation({ doi: "10.1234/dataset", year: 2022 })).status,
    "supplied_fields_match",
  );
  assert.equal(
    (await verifyCitation({ doi: "10.1234/offline" })).status,
    "unavailable",
  );
  assert.equal(
    (await verifyCitation({ doi: "10.1234/wrong" })).status,
    "unavailable",
  );
  assert.equal(
    (await verifyCitation({ doi: "10.1234/missing" })).status,
    "not_found",
  );
  await assert.rejects(verifyCitation({ doi: "10.1234/../other" }));
});
