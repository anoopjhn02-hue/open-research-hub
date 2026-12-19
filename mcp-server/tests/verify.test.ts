import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDataRecord, verify } from "../src/verify.js";
test("direct registry lookup rejects near matches and other resource types", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json({
      data: {
        id: "10.5555/" + url.split("/").pop(),
        attributes: {
          types: {
            resourceTypeGeneral: url.endsWith("book") ? "Book" : "Dataset",
          },
          relatedIdentifiers: [
            {
              relatedIdentifierType: "DOI",
              relatedIdentifier: "10.2222/exact",
              relationType: "IsSupplementTo",
            },
          ],
        },
      },
    }),
  );
  assert.equal(
    (await checkDataRecord("10.5555/data", "10.2222/ex")).status,
    "no_matching_relation",
  );
  assert.equal(
    (await checkDataRecord("10.5555/book", "10.2222/exact")).status,
    "unexpected_resource_type",
  );
  const result = await checkDataRecord("10.5555/data", "10.2222/exact");
  assert.deepEqual(result.matches, [
    { from: "10.5555/data", relation: "IsSupplementTo", to: "10.2222/exact" },
  ]);
});
test("an unavailable source does not establish a missing link", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("", { status: 503 }),
  );
  const r = await verify({
    identifier: "10.9999/not-in-index",
    repository: "org/example",
    dataset_doi: "10.9999/offline",
  });
  assert.equal(r.code.status, "unavailable");
  assert.equal(r.dataset.status, "unavailable");
});
