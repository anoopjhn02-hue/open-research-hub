import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { save, change, list } from "../src/personal.js";
import { remember, recall, revise } from "../src/memory.js";
const home = mkdtempSync(join(tmpdir(), "research-memory-"));
process.env.RESEARCH_HUB_HOME = home;
after(() => rmSync(home, { recursive: true, force: true }));
const project = "Thesis";
const finding = {
  project,
  kind: "finding" as const,
  content: "replication",
  tags: ["data"],
};
test("empty reads and existing pre-memory libraries", async () => {
  assert.equal((await recall({ project })).total, 0);
  assert(!existsSync(join(home, "personal.sqlite")));
  await save([{ title: "Paper", doi: "10.1234/sample" }], { note: "private" });
  assert.equal((await recall({ project })).total, 0);
  assert.equal((await list({})).total, 1);
});
test("source validation, keyword retrieval and project scoping", async () => {
  await assert.rejects(remember(finding), /Link/);
  await assert.rejects(remember({ ...finding, paper_ids: [99] }), /Unknown/);
  await remember({ ...finding, paper_ids: [1, 1] });
  const hit = await recall({
    project,
    query: "replication",
    tag: "data",
    paper_id: 1,
  });
  assert.equal(hit.total, 1);
  assert.match(JSON.stringify(hit), /10.1234/);
  assert(!JSON.stringify(hit).includes("private"));
  assert.equal((await recall({ project: "Other" })).total, 0);
  await assert.rejects(
    revise({ project: "Other", id: 1, revision: 1, confirm: true }),
    /missing/,
  );
});
test("removed papers leave visible missing links, stale revisions fail and forgetting is scoped", async () => {
  await change(1, 1, null);
  assert.match(JSON.stringify(await recall({ project })), /"missing":true/);
  const ref = { project, id: 1, revision: 1 };
  await revise({ ...ref, status: "superseded" });
  await assert.rejects(revise({ ...ref, confirm: true }), /changed/);
  assert.equal((await recall({ project })).total, 0);
  assert.equal((await recall({ project, status: "all" })).total, 1);
  await assert.rejects(
    revise({ ...ref, revision: 2, status: "active" }),
    /Unknown/,
  );
  await revise({ ...ref, revision: 2, confirm: true });
  assert.equal((await recall({ project, status: "all" })).total, 0);
});
test("paging, updates and resolved tasks", async () => {
  for (const content of ["first", "second"])
    await remember({ project, kind: "next_step", content });
  const page = await recall({ project, limit: 1 });
  assert.equal(page.next_offset, 1);
  assert.match(JSON.stringify(page.results), /second/);
  await revise({
    project,
    id: 3,
    revision: 1,
    status: "resolved",
    content: "done",
  });
  assert.equal(
    (await recall({ project, status: "resolved", query: "done" })).total,
    1,
  );
  assert.equal((await recall({ project })).total, 1);
});
