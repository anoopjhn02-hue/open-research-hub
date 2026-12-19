import { test } from "node:test";
import assert from "node:assert/strict";
import { linked, mentions } from "../src/library.js";
import type { Paper } from "../src/clients.js";
test("keep evidence and ignore misleading GitHub URLs", () => {
  const paper = {
    abstract:
      "https://github.com/example/project/tree/main. https://github.com.evil.test/a/b https://github.com@other.org/a/b https://huggingface.co/datasets/owner/corpus https://zenodo.org/records/123",
  } as Paper;
  const hits = mentions(paper);
  assert.deepEqual(
    hits.map((a) => a.kind),
    ["github", "dataset", "archive"],
  );
  assert.equal(hits[0].repository, "example/project");
  assert.equal(hits[0].url, "https://github.com/example/project/tree/main");
});
test("only return exact citation matches even when another service fails", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("/papers/")
      ? Response.json({
          id: "2401.12345",
          githubRepo: "https://github.com/owner/research",
        })
      : url.includes("/models")
        ? new Response("", { status: 503 })
        : Response.json([
            { id: "owner/d", tags: ["arxiv:2401.12345"] },
            { id: "owner/unrelated", tags: ["arxiv:2401.11111"] },
          ]),
  );
  const found = await linked("2401.12345", 3);
  assert.deepEqual(
    found.assets.map((r) => r.kind),
    ["github", "dataset"],
  );
  assert.equal(found.warnings.length, 1);
});
