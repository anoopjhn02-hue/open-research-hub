import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildIndex,
  searchIndex,
  listIndexes,
  dropIndex,
} from "../src/multisource.js";
import { review } from "../src/review.js";
import { save, list } from "../src/personal.js";

const home = mkdtempSync(join(tmpdir(), "hub-index-"));
beforeEach(() => {
  process.env.RESEARCH_HUB_HOME = mkdtempSync(join(home, "case-"));
});
after(() => rmSync(home, { recursive: true, force: true }));
const index_name = "Monsoon",
  query = "rainfall";
const config = {
  index_name,
  query,
  sources: ["openalex", "europe_pmc"] as ("openalex" | "europe_pmc")[],
};
const work = {
  title: "Rainfall",
  doi: "https://doi.org/10.1234/AbC",
  id: "https://openalex.org/W123",
  authorships: [{ author: { display_name: "Ada Tester" } }],
  publication_date: "2022-01-01",
  open_access: { is_oa: true, oa_url: "https://example.org/oa" },
  abstract_inverted_index: { private: [0] },
};
function alex() {
  return Response.json({
    results: [
      work,
      work,
      { ...work, doi: "10.1234/other" },
      { ...work, is_retracted: true, doi: "10.1234/retracted" },
      { ...work, open_access: { is_oa: false } },
    ],
  });
}
function europe() {
  return Response.json({
    resultList: {
      result: [
        {
          isOpenAccess: "Y",
          doi: "10.1234/abc",
          title: "Rainfall trends",
          abstractText: "Regional monsoon evidence.",
          license: "CC BY",
          id: "123",
          source: "MED",
        },
      ],
    },
  });
}
const offline = () => new Response("", { status: 503 });
test("merge exact identifiers, preserve provenance, license and offline review across pages", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls++;
    return url.includes("openalex") ? alex() : europe();
  });
  const info = await buildIndex(config);
  assert.equal(info.records, 4);
  assert.equal(info.unique, 2);
  assert.equal(info.duplicates, 2);
  assert.equal(info.with_abstract, 1);
  const page = await searchIndex({ index_name, limit: 1 });
  assert.equal(page.next_offset, 1);
  assert.equal(page.results[0].sources.length, 2);
  assert.equal(page.results[0].doi, "10.1234/abc");
  assert.equal(page.results[0].abstract_source, "europe_pmc");
  assert.equal((await searchIndex({ index_name, query: "private" })).total, 0);
  assert.equal(
    (
      await searchIndex({
        index_name,
        source: "europe_pmc",
        query: "regional",
        year_from: 2022,
      })
    ).total,
    1,
  );
  assert.equal(
    (await searchIndex({ index_name, query: "doi:10.1234/OTHER" })).total,
    1,
  );
  assert.equal(
    (await searchIndex({ index_name, query: "Ada", has_abstract: false }))
      .total,
    1,
  );
  const scope = { index_name, revision: info.revision };
  assert.equal((await review(scope)).screening.with_abstract, 1);
  assert.equal((await review(scope, true)).screening.examined, 2);
  await assert.rejects(review({ ...scope, collection: "Private" }));
  assert.equal(calls, 2);
});
test("refresh bypasses cache, keeps stale batches marked, protects concurrent revisions", async (t) => {
  let stage = 0;
  t.mock.method(globalThis, "fetch", async (url: string) =>
    stage === 2
      ? offline()
      : url.includes("openalex")
        ? alex()
        : stage === 1
          ? offline()
          : europe(),
  );
  const old = await buildIndex(config);
  await assert.rejects(buildIndex(config), /revision/);
  await assert.rejects(
    buildIndex({ ...config, revision: old.revision, query: "different" }),
    /original/,
  );
  stage = 1;
  const next = await buildIndex({ index_name, query, revision: old.revision });
  assert(next.partial);
  assert.equal(next.sources[1].status, "retained");
  assert.equal(next.sources[1].fetched, old.sources[1].fetched);
  assert.notEqual(next.revision, old.revision);
  await assert.rejects(
    searchIndex({ index_name, revision: old.revision }),
    /revision/,
  );
  await assert.rejects(
    dropIndex({ index_name, revision: old.revision, confirm: true }),
    /revision/,
  );
  stage = 2;
  await assert.rejects(
    buildIndex({ index_name, query, revision: next.revision }),
    /unavailable/,
  );
  assert.equal((await listIndexes({})).results[0].revision, next.revision);
});
test("all failures leave no snapshot, partial results and deletion preserve personal records", async (t) => {
  let available = false;
  t.mock.method(globalThis, "fetch", async (url: string) =>
    available && url.includes("openalex") ? alex() : offline(),
  );
  await assert.rejects(buildIndex(config));
  assert.deepEqual((await listIndexes({})).results, []);
  available = true;
  await save([{ title: "Personal", doi: "10.1234/private" }]);
  const info = await buildIndex(config);
  assert.equal(info.sources[1].status, "unavailable");
  await dropIndex({ index_name, revision: info.revision, confirm: true });
  await assert.rejects(searchIndex({ index_name }), /No such/);
  assert.equal((await list({})).total, 1);
});
test("arXiv version IDs and arXiv DOI resolve to one record", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("openalex")
      ? Response.json({
          results: [{ ...work, doi: "10.48550/arXiv.2401.12345" }],
        })
      : new Response(
          "<feed><entry><id>https://arxiv.org/abs/2401.12345v2</id><title>Rainfall</title><summary>Text</summary></entry></feed>",
        ),
  );
  const info = await buildIndex({
    query,
    index_name,
    sources: ["arxiv", "openalex"],
  });
  assert.equal(info.unique, 1);
  assert.equal(info.sources[0].count, 1);
  assert.equal(
    (await searchIndex({ index_name })).results[0].id,
    "arxiv:2401.12345",
  );
});
