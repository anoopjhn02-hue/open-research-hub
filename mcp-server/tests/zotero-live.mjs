// Explicit opt-in only. Never print bibliographic data from a private library.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { items, collections, importItems } from "../dist/zotero.js";
import { remember, recall } from "../dist/memory.js";
import { list } from "../dist/personal.js";

const mode = process.argv[2];
assert(["--local", "--public"].includes(mode), "Specify --local or --public");
const home = mkdtempSync(join(tmpdir(), "hub-live-"));
process.env.RESEARCH_HUB_HOME = home;
process.env.RESEARCH_HUB_ZOTERO = "local";
const original = globalThis.fetch;
try {
  // Exercise the same v3 request parameters and parsers against a public library.
  // The shipping connector stays loopback-only. No local items enter this branch.
  if (mode === "--public")
    globalThis.fetch = async (input, opts) => {
      const url = new URL(input);
      assert.equal(url.origin, "http://127.0.0.1:23119");
      assert(
        ["/api/users/0/items/top", "/api/users/0/collections"].includes(
          url.pathname,
        ),
      );
      const target = new URL(
        "https://api.zotero.org/groups/691/" +
          url.pathname.slice("/api/users/0/".length),
      );
      target.search = url.search;
      const response = await original(target, opts);
      if (!response.ok) console.error("Public API status", response.status);
      return response;
    };
  await collections({ limit: 1 });
  const page = await items({ limit: 25 });
  assert(page.results.length, "No supported references in first page");
  const selected = page.results.find((r) => r.doi) ?? page.results[0];
  const input = { keys: [selected.zotero] };
  const first = await importItems(input);
  assert.equal(first.results[0].action, "saved");
  const { results } = await list({});
  assert.equal(results[0].title, selected.title);
  assert.equal(results[0].doi, selected.doi);
  assert.equal((await importItems(input)).results[0].action, "skipped");
  await remember({
    project: "Live",
    kind: "next_step",
    content: "Read source",
    paper_ids: [first.results[0].id],
  });
  assert.equal(
    (await recall({ project: "Live" })).results[0].sources[0].title,
    selected.title,
  );
  console.log(
    mode,
    Boolean(selected.doi) ? "with DOI" : "without DOI",
    "collections, search, import, title and DOI comparison, duplicate skip and memory link passed",
  );
} finally {
  globalThis.fetch = original;
  rmSync(home, { recursive: true, force: true });
}
