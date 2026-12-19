import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { save, list, change, paper } from "../src/personal.js";
import { items, collections, importItems } from "../src/zotero.js";

const base = mkdtempSync(join(tmpdir(), "hub-test-"));
const original = globalThis.fetch;
beforeEach(() => {
  process.env.RESEARCH_HUB_HOME = mkdtempSync(join(base, "case-"));
  delete process.env.RESEARCH_HUB_ZOTERO;
  globalThis.fetch = async () => {
    throw Error("network forbidden");
  };
});
after(() => {
  globalThis.fetch = original;
  rmSync(base, { recursive: true, force: true });
});
const a = { title: "Paper A", doi: "10.1234/AbC" };
const b = { title: "Paper B", url: "https://example.org/b" };
test("persistent records, DOI normalization, private notes and stale revisions", async () => {
  await save([a], {
    note: "uncertainty",
    tags: ["x", "x"],
    collection: "Study",
  });
  assert.equal(
    (await save([{ ...a, doi: "https://doi.org/10.1234/abc" }])).results[0]
      .action,
    "skipped",
  );
  const output = await list({
    collection: "Study",
    tag: "x",
    status: "to_read",
  });
  assert.equal(output.total, 1);
  assert(!JSON.stringify(output).includes("uncertainty"));
  assert.equal((await list({ query: "uncertainty" })).total, 0);
  await change(1, 1, { status: "read" });
  await assert.rejects(change(1, 1, null), /changed/);
  assert.equal(
    (await list({ query: "uncertainty", include_notes: true, status: "read" }))
      .total,
    1,
  );
  await change(1, 2, null);
  assert.equal((await list({})).total, 0);
});
test("URL dedup, paging, safe validation and independent directories", async () => {
  await save([a, b, b]);
  assert.equal((await list({ limit: 1 })).next_offset, 1);
  assert.equal((await list({ limit: 1, offset: 1 })).next_offset, null);
  assert(!paper.safeParse({ ...b, url: "file:///tmp/paper" }).success);
  assert(!paper.safeParse({ ...b, url: "broken" }).success);
  assert(!paper.safeParse({ ...b, url: "https://u:p@example.org" }).success);
  process.env.RESEARCH_HUB_HOME = join(base, "other");
  assert.equal((await list({})).total, 0);
});
const item = {
  key: "ABCD2345",
  data: {
    title: "Paper A",
    itemType: "journalArticle",
    DOI: a.doi,
    date: "March 2023",
    creators: [{ creatorType: "author", name: "Lab" }],
    extra: "private",
  },
};
test("Zotero opt in, fixed local URL, collection paging, limited output, idempotent imports", async () => {
  await assert.rejects(items({}), /RESEARCH_HUB_ZOTERO/);
  process.env.RESEARCH_HUB_ZOTERO = "local";
  const requests: URL[] = [];
  globalThis.fetch = async (url, opts) => {
    const u = new URL(String(url));
    assert.equal(u.origin, "http://127.0.0.1:23119");
    assert.equal(opts?.redirect, "error");
    assert.equal(opts?.method ?? "GET", "GET");
    requests.push(u);
    return u.pathname.endsWith("/collections")
      ? Response.json([{ key: "BOOK2345", data: { name: "Books" } }], {
          headers: { "Total-Results": "2" },
        })
      : Response.json([
          item,
          { key: "BBBB2222", data: { itemType: "note", title: "private" } },
        ]);
  };
  assert.equal((await collections({ limit: 1 })).next_offset, 1);
  const page = await items({ query: "a & b", collection_key: "BOOK2345" });
  assert.equal(
    requests[1].pathname,
    "/api/users/0/collections/BOOK2345/items/top",
  );
  assert.equal(requests[1].searchParams.get("q"), "a & b");
  assert.equal(page.excluded, 1);
  assert(!JSON.stringify(page).includes("private"));
  assert.equal(page.results[0].year, 2023);
  assert.deepEqual(page.results[0].authors, ["Lab"]);
  const selection = { keys: [item.key], collection: "My books" };
  await importItems(selection);
  assert.equal(requests[2].searchParams.get("itemKey"), item.key);
  assert.equal((await importItems(selection)).results[0].action, "skipped");
  assert.equal((await list({ collection: "My books" })).total, 1);
});
test("missing selection, key injection and server errors never save a partial batch", async () => {
  process.env.RESEARCH_HUB_ZOTERO = "local";
  globalThis.fetch = async () => Response.json([item]);
  await assert.rejects(
    importItems({ keys: [item.key, "AAAA2222"] }),
    /missing/,
  );
  await assert.rejects(items({ collection_key: "../items" }));
  globalThis.fetch = async () => new Response("secret", { status: 403 });
  await assert.rejects(collections({}), /Zotero unavailable/);
  assert.equal((await list({})).total, 0);
});
test("conflicts roll back an entire batch", async () => {
  await save([a, { ...b, zotero: item.key }]);
  await assert.rejects(
    save([
      { title: "New", doi: "10.1234/new" },
      { ...a, zotero: item.key },
    ]),
    /Conflicting/,
  );
  assert.equal((await list({})).total, 2);
});
