import { checkResearcherTools } from "./researcher-smoke.mjs";
import manifest from "../../package.json" with { type: "json" };
import { mkdtempSync, rmSync, readFileSync } from "node:fs";

import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const home = mkdtempSync(join(tmpdir(), "hub-client-"));
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
const input = process.argv[2];
// Run outside this same-named checkout so npx resolves the published binary.
const spec =
  input?.endsWith(".tgz") && !input.startsWith("https://")
    ? resolve(input)
    : input;
if (!spec) throw Error("Pass an npm tarball path or release URL");
// Older npx versions try to execute absolute archive paths as shell commands.
// Preserve the documented short invocation for the GitHub URL.
const launch = spec.startsWith("https://")
  ? ["-y", spec]
  : ["-y", "--package=" + spec, "open-research-hub-mcp"];
const client = new Client({ name: "installation-test", version: "1" });
const transport = new StdioClientTransport({
  command: "npx",
  args: launch,
  cwd: home,
  env: { ...process.env, RESEARCH_HUB_HOME: home },
});
try {
  await client.connect(transport, { timeout: 120000 });
  const { tools } = await client.listTools();
  assert.equal(client.getServerVersion().version, manifest.version);
  await checkResearcherTools(client, home);
  // Use the installed server's CLI through npx without shell interpolation.
  const { sync: run } = createRequire(import.meta.url)("cross-spawn");
  const diagnostic = run("npx", [...launch, "--doctor"], {
    cwd: home,
    env: { ...process.env, RESEARCH_HUB_HOME: home },
    timeout: 120000,
    encoding: "utf8",
  });
  assert.equal(diagnostic.status, 0, "Installed diagnostic failed");
  const health = JSON.parse(diagnostic.stdout);
  assert.equal(health.ok, true);
  assert.equal(health.version, manifest.version);
  assert.equal(health.tools, tools.length);
  const deck = join(home, "example.pptx");
  const exported = run(
    "npx",
    [
      ...launch,
      "--student-export",
      fileURLToPath(
        new URL("../../examples/student-brief.json", import.meta.url),
      ),
      deck,
    ],
    {
      cwd: home,
      env: { ...process.env, RESEARCH_HUB_HOME: home },
      timeout: 120000,
    },
  );
  assert.equal(exported.status, 0, "Installed PowerPoint export failed");
  assert.equal(readFileSync(deck).subarray(0, 2).toString(), "PK");
  assert(tools.some((t) => t.name === "verify_research_links"));
  for (const name of [
    "get_quality_checklist",
    "assess_research_quality",
    "save_quality_appraisal",
    "list_quality_appraisals",
    "compare_quality_appraisals",
    "remove_quality_appraisal",
    "create_living_review",
    "list_living_reviews",
    "read_living_review",
    "get_living_review_history",
    "refresh_living_review",
    "remove_living_review",
    "build_research_index",
    "search_research_index",
    "list_research_indexes",
    "remove_research_index",
    "generate_literature_review",
    "analyze_full_text",
    "verify_citation",
    "discover_research_gaps",
    "save_research_memory",
    "recall_research_memory",
    "update_research_memory",
    "forget_research_memory",
    "save_personal_paper",
    "search_personal_library",
    "update_personal_paper",
    "remove_personal_paper",
    "search_zotero",
    "import_from_zotero",
    "list_zotero_collections",
    "semantic_search",
    "discover_datasets",
    "prepare_dataset_contribution",
    "get_research_graph",
    "get_citation_network",
    "check_reproducibility",
  ])
    assert(tools.some((t) => t.name === name));
  const resources = (await client.listResources()).resources;
  assert.equal(resources.length, 6);
  const regression = await client.callTool({
    name: "run_research_benchmark",
    arguments: {},
  });
  assert.equal(regression.structuredContent.matches_baseline, true);
  const aggregate = await client.callTool({
    name: "get_benchmark_report",
    arguments: {},
  });
  assert.equal(aggregate.structuredContent.documents, 5183);
  assert.equal(aggregate.structuredContent.queries, 300);
  const indexes = await client.callTool({
    name: "list_research_indexes",
    arguments: {},
  });
  assert.deepEqual(indexes.structuredContent.results, []);
  const living = await client.callTool({
    name: "list_living_reviews",
    arguments: { due_only: true },
  });
  assert.deepEqual(living.structuredContent.results, []);
  const updatePrompt = await client.getPrompt({
    name: "review_updates",
    arguments: { review_name: "Sample" },
  });
  assert(updatePrompt.messages[0].content.text.includes("read_living_review"));
  const design = { study_design: "observational" };
  const assessment = await client.callTool({
    name: "assess_research_quality",
    arguments: {
      ...design,
      text: "We used regression analysis to adjust for confounding.",
    },
  });
  assert(
    assessment.structuredContent?.criteria.some(
      (c) => c.status === "cue_found",
    ),
    assessment.content[0].text,
  );
  const { source_version, rubric_version } = assessment.structuredContent;
  const judgment = {
    ...design,
    study_id: "Demo",
    outcome: "Example",
    source_version,
    rubric_version,
    confirm: true,
    decisions: [
      { criterion: "analysis", judgment: "unclear", reason: "No details" },
    ],
  };
  const ids = [];
  for (const reviewer of ["A", "B"]) {
    const result = await client.callTool({
      name: "save_quality_appraisal",
      arguments: { ...judgment, reviewer },
    });
    assert(result.structuredContent?.appraisal_id, result.content[0].text);
    ids.push(result.structuredContent.appraisal_id);
  }
  const comparison = await client.callTool({
    name: "compare_quality_appraisals",
    arguments: { first: ids[0], second: ids[1] },
  });
  assert(comparison.structuredContent?.comparable);
  assert.equal(
    (await client.callTool({ name: "list_quality_appraisals", arguments: {} }))
      .structuredContent.results.length,
    2,
  );
  for (const appraisal_id of ids)
    assert(
      (
        await client.callTool({
          name: "remove_quality_appraisal",
          arguments: { appraisal_id, confirm: true },
        })
      ).structuredContent.removed,
    );
  const saved = await client.callTool({
    name: "save_personal_paper",
    arguments: { title: "Demo", doi: "10.1234/test", note: "private" },
  });
  assert.equal(
    saved.structuredContent?.results[0].action,
    "saved",
    saved.content[0].text,
  );
  const review = await client.callTool({
    name: "generate_literature_review",
    arguments: { query: "learning", limit: 1 },
  });
  assert(
    review.structuredContent?.screening.examined > 0,
    review.content[0].text,
  );
  const gaps = await client.callTool({
    name: "discover_research_gaps",
    arguments: {
      query: "learning",
      themes: ["privacy", "equity"],
      contexts: ["online"],
    },
  });
  assert.equal(gaps.structuredContent.cells.length, 2);
  assert.equal(
    gaps.structuredContent.screening.included,
    review.structuredContent.screening.included,
  );
  const personal = await client.callTool({
    name: "search_personal_library",
    arguments: { query: "demo" },
  });
  assert.equal(personal.structuredContent.total, 1);
  assert(!JSON.stringify(personal).includes("private"));
  const project = "test";
  const memory = await client.callTool({
    name: "save_research_memory",
    arguments: { project, kind: "finding", content: "sample", paper_ids: [1] },
  });
  assert.equal(memory.structuredContent?.revision, 1, memory.content[0].text);
  const resumed = new Client({ name: "resume", version: "1" });
  try {
    await resumed.connect(
      new StdioClientTransport({
        command: "npx",
        args: launch,
        cwd: home,
        env: { ...process.env, RESEARCH_HUB_HOME: home },
      }),
    );
    const state = await resumed.callTool({
      name: "recall_research_memory",
      arguments: { project },
    });
    assert.equal(
      state.structuredContent.results[0].sources[0].doi,
      "10.1234/test",
    );
    assert(!JSON.stringify(state).includes("private"));
  } finally {
    await resumed.close();
  }
  const ref = { project, id: 1, revision: 1 };
  const changed = await client.callTool({
    name: "update_research_memory",
    arguments: { ...ref, status: "superseded" },
  });
  assert.equal(changed.structuredContent.revision, 2);
  assert(
    (
      await client.callTool({
        name: "forget_research_memory",
        arguments: { ...ref, revision: 2 },
      })
    ).isError,
  );
  assert(
    (
      await client.callTool({
        name: "forget_research_memory",
        arguments: { ...ref, revision: 2, confirm: true },
      })
    ).structuredContent.removed,
  );
  const offline = await client.callTool({
    name: "semantic_search",
    arguments: { query: "federated learning" },
  });
  assert(offline.structuredContent.documents > 0);
  const datasets = await client.callTool({
    name: "discover_datasets",
    arguments: { query: "rainfall" },
  });
  assert(datasets.structuredContent.results.length > 0);
  const data = await client.callTool({
    name: "search_library",
    arguments: { limit: 1 },
  });
  assert(!data.isError);
  assert(data.structuredContent.total > 0);
  const graph = await client.callTool({
    name: "get_research_graph",
    arguments: { identifiers: [data.structuredContent.results[0].id] },
  });
  assert(graph.structuredContent?.nodes?.length > 0);
  console.log(
    tools.length,
    "tools,",
    resources.length,
    "resources,",
    data.structuredContent.total,
    "unique papers",
  );
} finally {
  await client.close();
  rmSync(home, { recursive: true, force: true });
}
