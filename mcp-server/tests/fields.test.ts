import test from "node:test";
import assert from "node:assert/strict";
import { searchField } from "../src/fields.js";
import { mapSchema } from "../src/trace.js";
import { withoutCache } from "../src/http.js";

test("browse fields offline and reject ambiguous or unknown search scopes", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw Error("offline");
  });
  const dir = await searchField({});
  assert.equal(dir.fields?.length, 26);
  const sub = await searchField({ subfield_id: 1702 });
  assert.equal(sub.field_id, 17);
  assert.equal(sub.subfields?.length, 1);
  for (const params of [
    { query: "abc" },
    { field_id: 17, subfield_id: 1702 },
    { field_id: 9999 },
    { field_id: 17, limit: 13 },
  ]) {
    await assert.rejects(searchField(params));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("bounded OpenAlex subfield returns trace input, partial counts and excluded retraction leads", async (t) => {
  const item = {
    id: "https://openalex.org/W22",
    title: "Study",
    doi: "https://doi.org/10.1234/abc",
    open_access: { is_oa: true },
    primary_topic: { subfield: { id: "https://openalex.org/subfields/1702" } },
    abstract_inverted_index: { Text: [0] },
  };
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      meta: { count: 5 },
      results: [
        item,
        { ...item, doi: "10.1234/def", is_retracted: true },
        item,
      ],
    }),
  );
  const r = await searchField({
    subfield_id: 1702,
    query: "example",
    limit: 3,
  });
  const url = new URL(mock.mock.calls[0].arguments[0] as string);
  assert.equal(
    url.searchParams.get("filter"),
    "primary_topic.subfield.id:1702,is_oa:true",
  );
  assert.equal(r.total_available, 5);
  assert.equal(r.sampled_count, 3);
  assert.equal(r.excluded_count, 2);
  assert.ok(r.partial && r.coverage_warning);
  assert.equal(r.integrity_leads?.[0].record_id, "doi:10.1234/def");
  assert.equal(r.passages?.[0].source_id, "doi:10.1234/abc");
  mapSchema.parse({
    claims: [{ id: "C1", text: "Text" }],
    passages: r.passages,
  });
});
test("unknown and failed coverage differ from a complete empty page", async (t) => {
  let response: any = { meta: { count: 0 }, results: [] };
  t.mock.method(globalThis, "fetch", async () =>
    response ? Response.json(response) : new Response("error", { status: 503 }),
  );
  const search = () =>
    withoutCache(() => searchField({ field_id: 17, query: "example" }));
  assert.equal((await search()).partial, false);
  response = { results: [] };
  assert.equal((await search()).total_available, null);
  response = null;
  assert.match((await search()).coverage_warning ?? "", /unavailable/);
});
