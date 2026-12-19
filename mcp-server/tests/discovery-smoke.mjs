import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const offline =
  "data:text/javascript," +
  encodeURIComponent("globalThis.fetch = () => process.exit(79)");
const record = { doi: "10.1234/lesson", title: "Learning with feedback" };
const text =
  "Peer feedback increased classroom participation in the study cohort.";
const passages = [
  {
    source_id: "openalex:W12",
    title: record.title,
    section: "Abstract",
    tag: "[openalex:W12 | OpenAlex abstract excerpt]",
    text,
  },
];

for (const core of [false, true]) {
  const home = mkdtempSync(join(tmpdir(), "hub-discovery-"));
  const client = new Client({ name: "discovery-smoke", version: "1" });
  async function call(name, args = {}) {
    const reply = await client.callTool({ name, arguments: args });
    assert.ok(
      !reply.isError && reply.structuredContent,
      name + " " + reply.content[0]?.text,
    );
    return reply.structuredContent;
  }
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["--import", offline, entry],
        env: {
          RESEARCH_HUB_HOME: home,
          ...(core ? { RESEARCH_HUB_TOOLSETS: "core" } : {}),
        },
      }),
    );
    const tools = (await client.listTools()).tools.map((t) => t.name);
    assert.equal(new Set(tools).size, core ? 14 : 69);
    const question = "How does peer feedback affect participation?";
    const prompt = await client.getPrompt({
      name: "research_anything",
      arguments: { question },
    });
    const plan = prompt.messages.map((m) => m.content.text).join(" ");
    assert.ok(plan.includes(question));
    assert.match(plan, /search_openalex_field/);
    assert.match(plan, /verify_evidence_trace/);
    const directory = await call("search_openalex_field");
    assert.equal(directory.fields.length, 26);
    assert.equal(
      (await call("search_openalex_field", { subfield_id: 1702 })).field_id,
      17,
    );
    const mapping = await call("map_claim_evidence", {
      claims: [{ id: "c1", text }],
      passages,
    });
    const { trace } = mapping.mappings[0].candidates[0];
    assert.equal(trace.source_id, passages[0].source_id);
    assert.equal(
      (await call("verify_evidence_trace", { trace, passages })).status,
      "matched",
    );
    const designs = new Set();
    for (const study_design of [
      "law",
      "economics",
      "humanities",
      "engineering",
      "education",
    ]) {
      const list = await call("get_quality_checklist", { study_design });
      assert.equal(list.study_design, study_design);
      const ids = list.criteria.map((c) => c.id);
      assert.equal(new Set(ids).size, ids.length);
      designs.add(ids.join(","));
      const report = await call("assess_research_quality", {
        study_design,
        text,
      });
      assert.deepEqual(
        report.criteria.map((c) => c.id),
        ids,
      );
    }
    assert.equal(designs.size, 5);
    const vault = {
      name: "export_obsidian_notes",
      arguments: { records: [{ id: "lesson", ...record }] },
    };
    if (core) {
      assert.ok(!tools.includes(vault.name));
      assert.ok(!tools.includes("resolve_manuscript_citations"));
      const denied = await client
        .callTool(vault)
        .catch((e) => ({ isError: true, content: [{ text: e.message }] }));
      assert.ok(denied.isError);
      assert.match(denied.content[0].text, /not found|unknown tool/i);
    } else {
      const preview = await call(vault.name, vault.arguments);
      assert.equal(preview.dry_run, true);
      assert.equal(preview.files[0].content, undefined);
      const notes = await call(vault.name, {
        ...vault.arguments,
        dry_run: false,
      });
      assert.ok(notes.files[0].content.includes(record.title));
      const writing = await call("resolve_manuscript_citations", {
        text: "Study [@doi:10.1234/lesson]",
        records: [record],
      });
      assert.equal(writing.text, "Study [@hub1]");
      assert.ok(
        writing.bibtex.includes(record.doi) && writing.ris.includes(record.doi),
      );
    }
    console.log("Offline discovery passed", tools.length, "tools");
  } finally {
    await client.close();
    rmSync(home, { recursive: true, force: true });
  }
}
