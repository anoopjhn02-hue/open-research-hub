import { test } from "node:test";
import assert from "node:assert/strict";
import { createIndex, semanticSearch } from "../src/semantic.js";
import { discover } from "../src/datasets.js";
import { prepare, catalog, community } from "../src/community.js";
import { paper } from "../src/clients.js";

test("latent topics bridge documents without query overlap and exclude unrelated terms", () => {
  const rows = [
    "rainfall storm monsoon",
    "storm monsoon climate",
    "climate monsoon precipitation",
    "inflation prices money",
    "money prices economy",
    "cost inflation economy",
  ].map((title, i) =>
    paper(
      { id: String(i), authors: [], title },
      i < 3 ? "engineering-climate" : "economics-finance",
    ),
  );
  const lookup = createIndex(rows, 2);
  const r = lookup({ query: "rainfall" });
  assert.equal(r.results[0].id, "0");
  assert(r.results.some((hit) => hit.id === "2" && hit.match === "topic_only"));
  assert(!r.results.some((hit) => hit.domain === "economics-finance"));
  assert.equal(
    lookup({ query: "rainfall", domain: "economics-finance" }).results.length,
    0,
  );
  assert.equal(lookup({ query: "zzunmatchedword" }).results.length, 0);
  assert.deepEqual(r, createIndex(rows, 2)({ query: "rainfall" }));
});
test("offline tools never query the configured remote snapshot or a provider", async (t) => {
  const prev = process.env.BASE_PAGES_URL;
  process.env.BASE_PAGES_URL = "https://example.org";
  t.after(() => {
    if (prev === undefined) delete process.env.BASE_PAGES_URL;
    else process.env.BASE_PAGES_URL = prev;
  });
  const mocked = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected network");
  });
  const r = await semanticSearch({
    query: "learning",
    domain: "computer-science",
    limit: 2,
  });
  assert(
    r.documents > 0 &&
      r.results.length <= 2 &&
      r.results.every((h) => h.domain === "computer-science"),
  );
  const d = await discover({ query: "rainfall" });
  assert(d.results.some((h) => h.access === "previously_checked"));
  assert.equal(mocked.mock.callCount(), 0);
});
test("dataset discovery checks actual access flags and license, deduplicates and separates unknown access", async (t) => {
  const zen = (id: number, access_right = "open", license = "cc-zero") => ({
    id,
    doi: "10.5555/rain",
    metadata: {
      title: "Rain",
      access_right,
      license: { id: license },
      resource_type: { type: "dataset" },
    },
  });
  const hf = (
    id: string,
    gated: boolean | string,
    licenses = ["cc-by-4.0"],
  ) => ({
    id,
    gated,
    private: false,
    tags: licenses.map((l) => "license:" + l),
  });
  const dc = (id: string) => ({
    id,
    attributes: {
      types: { resourceTypeGeneral: "Dataset" },
      rightsList: [
        { rightsUri: "https://creativecommons.org/licenses/by/4.0/" },
      ],
      titles: [{ title: "Rain" }],
    },
  });
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("zenodo"))
      return Response.json({
        hits: {
          hits: [
            zen(1, "restricted"),
            zen(2, "open", "cc-by-nc"),
            zen(3),
            zen(4),
          ],
        },
      });
    if (url.includes("huggingface"))
      return Response.json([
        hf("test/gated", "auto"),
        hf("test/unlicensed", false, []),
        hf("test/ok", false),
        hf("test/mixed", false, ["cc-by-4.0", "other"]),
      ]);
    return Response.json({ data: [dc("10.5555/RAIN"), dc("10.5555/other")] });
  });
  const a = await discover({ query: "rain", online: true });
  assert.deepEqual(
    a.results.map((h) => h.url),
    ["https://zenodo.org/records/3", "https://huggingface.co/datasets/test/ok"],
  );
  const b = await discover({
    query: "rain",
    online: true,
    include_unconfirmed: true,
  });
  assert.deepEqual(
    b.results.map((h) => h.access),
    ["open", "ungated", "unconfirmed"],
  );
});
test("provider outages are visible and preserve other results", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("zenodo")
      ? new Response("", { status: 503 })
      : Response.json([
          {
            id: "demo/test",
            private: false,
            gated: false,
            tags: ["license:mit"],
          },
        ]),
  );
  const d = await discover({ query: "sample", online: true });
  assert.equal(d.results.length, 1);
  assert.deepEqual(d.warnings, ["zenodo unavailable"]);
});
test("contribution validator accepts metadata only, rejects duplicate DOIs, unsafe input and invalid dates", () => {
  const row = {
    ...community[0],
    provider: "zenodo",
    id: "987654321",
    doi: "10.1234/fixture",
    checked_on: "2024-05-01",
  };
  assert.equal(prepare(row).valid, true);
  assert.equal(prepare(row).submitted, false);
  for (const patch of [
    { id: "../admin" },
    { license: "unknown" },
    { file: "private.csv" },
    { title: "<script>" },
    { checked_on: "2025-02-30" },
    { checked_on: "2999-01-01" },
    { keywords: ["data", "DATA"] },
  ])
    assert.equal(prepare({ ...row, ...patch }).valid, false);
  assert.throws(() =>
    catalog([row, { ...row, id: "222", doi: "10.1234/FIXTURE" }]),
  );
  assert.equal(prepare(community[0]).valid, false);
});
