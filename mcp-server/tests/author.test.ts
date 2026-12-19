import test from "node:test";
import assert from "node:assert/strict";
import { verifyCitation } from "../src/citation.js";

test("same family name does not guarantee the full author matches", async (t) => {
  const doi = "10.1234/author-crossref";
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      message: {
        DOI: doi,
        author: [
          { given: "Ari", family: "Chen" },
          { given: "Jo", family: "Chen" },
        ],
      },
    }),
  );
  const legacy = await verifyCitation({ doi, first_author_family: "Chen" });
  assert.equal(legacy.status, "supplied_fields_match");
  assert.equal(legacy.checks.length, 1);
  const collision = await verifyCitation({
    doi,
    first_author_family: "Chen",
    first_author_full: "Jo Chen",
  });
  assert.equal(collision.status, "metadata_mismatch");
  assert.equal(
    collision.checks.find((c) => c.field === "first_author_full")?.status,
    "mismatch",
  );
  assert.equal(
    collision.checks.find((c) => c.field === "first_author_family")?.status,
    "match",
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("DataCite fallback preserves compound family names and requires both name parts", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    urls.push(url.hostname);
    if (url.hostname === "api.crossref.org")
      return new Response(null, { status: 404 });
    const id = url.pathname.slice("/dois/".length);
    const creator = id.endsWith("partial")
      ? { familyName: "de la Cruz", name: "de la Cruz, Pia" }
      : { givenName: "Pia", familyName: "de la Cruz" };
    return Response.json({ data: { id, attributes: { creators: [creator] } } });
  });
  const first_author_full = "Pia de la Cruz";
  const complete = await verifyCitation({
    doi: "10.1234/author-complete",
    first_author_full,
  });
  assert.equal(complete.status, "supplied_fields_match");
  assert.equal(complete.checks[0].actual, first_author_full);
  const partial = await verifyCitation({
    doi: "10.1234/author-partial",
    first_author_full,
  });
  assert.equal(partial.status, "incomplete");
  assert.equal(partial.checks[0].status, "unknown");
  assert.deepEqual(urls, [
    "api.crossref.org",
    "api.datacite.org",
    "api.crossref.org",
    "api.datacite.org",
  ]);
});
