import { checkResearcherTools } from "./researcher-smoke.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const home = mkdtempSync(join(tmpdir(), "hub-client-"));
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const client = new Client({ name: "library-smoke", version: "1" });
const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: { RESEARCH_HUB_HOME: home },
  }),
);
try {
  const tools = await client.listTools(),
    { resources } = await client.listResources();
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
        command: process.execPath,
        args: [entry],
        env: { RESEARCH_HUB_HOME: home },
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
  for (const name of [
    "get_quality_checklist",
    "assess_research_quality",
    "save_quality_appraisal",
    "list_quality_appraisals",
    "compare_quality_appraisals",
    "remove_quality_appraisal",
    "export_review_prisma_and_citations",
    "get_evidence_passages",
    "save_evidence_matrix",
    "export_evidence_matrix",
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
    assert(tools.tools.some((t) => t.name === name));

  const synthesis = await client.getPrompt({
    name: "review_and_find_gaps",
    arguments: { query: "education" },
  });
  assert.match(synthesis.messages[0].content.text, /education/);
  assert.match(
    synthesis.messages[0].content.text,
    /generate_literature_review/,
  );
  const prompt = await client.getPrompt({
    name: "study_paper",
    arguments: { identifier: "2409.06857" },
  });
  assert(prompt.messages[0].content.text.includes("2409.06857"));
  assert.match(prompt.messages[0].content.text, /verify_research_links/);
  const { prompts } = await client.listPrompts();
  for (const [name, arg] of [
    ["review_and_find_gaps", "query"],
    ["study_paper", "identifier"],
  ]) {
    assert.deepEqual(
      prompts.find((p) => p.name === name)?.arguments?.map((a) => a.name),
      [arg],
    );
  }
  let count = 0;
  for (const { uri } of resources) {
    const r = await client.readResource({ uri });
    count += JSON.parse(r.contents[0].text).length;
  }
  console.log(
    tools.tools.length,
    "tools",
    resources.length,
    "resources",
    count,
    "entries",
  );
  async function call(name, args) {
    const r = await client.callTool({ name, arguments: args });
    assert(!r.isError, r.content[0].text);
    assert(r.structuredContent);
    return JSON.parse(r.content[0].text);
  }
  await checkResearcherTools(client, home);
  await call("update_personal_paper", {
    id: 1,
    revision: 1,
    status: "reading",
  });
  assert.equal(
    (
      await call("search_personal_library", {
        status: "reading",
        include_notes: true,
      })
    ).results[0].note,
    "private",
  );
  assert(
    (
      await client.callTool({
        name: "remove_personal_paper",
        arguments: { id: 1, revision: 2 },
      })
    ).isError,
  );
  await call("remove_personal_paper", { id: 1, revision: 2, confirm: true });
  assert.equal((await call("search_personal_library", {})).total, 0);
  const semantic = await call("semantic_search", {
    query: "federated learning",
  });
  assert(semantic.documents > 0);
  const catalog = await call("discover_datasets", { query: "rainfall" });
  assert(catalog.results.some((r) => r.id === "15567657"));
  const draft = await call("prepare_dataset_contribution", {
    provider: "zenodo",
    id: "15567657",
    title: "Existing dataset",
    domain: "engineering-climate",
    license: "cc-by-4.0",
    checked_on: "2026-12-19",
    keywords: ["rainfall"],
  });
  assert.equal(draft.submitted, false);
  assert.equal(draft.valid, false);
  console.log(
    "Offline search",
    semantic.documents,
    semantic.results[0]?.title,
    "Catalog",
    catalog.results.length,
  );
  const papers = await call("search_library", { asset: "github" });
  console.log(papers.total, "papers mentioning GitHub");
  if (papers.results.length) {
    const p = papers.results[0];
    const graph = await call("get_research_graph", {
      identifiers: papers.results.slice(0, 3).map((p) => p.id),
    });
    assert(graph.nodes.some((n) => n.kind === "github"));
    assert(graph.edges.every((e) => e.source));
    console.log("Snapshot graph", graph.nodes.length, graph.edges.length);
    const result = await call("get_research_assets", {
      identifier: p.id,
      online: false,
    });
    assert.equal(result.paper.id, p.id);
    assert(result.assets.some((a) => a.repository));
    console.log(result.assets[0].repository);
  }
  if (process.argv.includes("--index")) {
    const index_name = "live-test";
    const result = await call("build_research_index", {
      index_name,
      query: "machine learning",
      per_source: 8,
    });
    console.log(
      "Index",
      result.sources.map((s) => [s.source, s.status, s.count]),
      result.unique,
      result.with_abstract,
    );
    assert(result.unique > 0);
    const ref = { index_name, revision: result.revision };
    const review_name = "live-review";
    const initial = await call("create_living_review", {
      review_name,
      index_name,
      index_revision: result.revision,
    });
    assert.equal(initial.version, 1);
    const refresh = await call("refresh_living_review", {
      review_name,
      revision: initial.revision,
    });
    assert.equal(refresh.version, 2);
    assert.equal(
      (await call("get_living_review_history", { review_name })).results.length,
      2,
    );
    console.log(
      "Living review",
      initial.screening.included,
      refresh.screening.included,
      refresh.index.partial,
    );
    const page = await call("search_research_index", { ...ref, limit: 2 });
    assert.equal(page.total, result.unique);
    const reader = new Client({ name: "offline-index", version: "1" });
    try {
      await reader.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [entry],
          env: { RESEARCH_HUB_HOME: home },
        }),
      );
      const reopened = await reader.callTool({
        name: "search_research_index",
        arguments: { ...ref, limit: 2 },
      });
      assert.deepEqual(reopened.structuredContent.results, page.results);
      const historical = await reader.callTool({
        name: "read_living_review",
        arguments: { review_name, version: 1 },
      });
      assert.equal(historical.structuredContent.revision, initial.revision);
      console.log(
        "Second MCP process recovered the original review and ranked page",
      );
    } finally {
      await reader.close();
    }
    const review = await call("generate_literature_review", ref);
    assert.equal(review.screening.examined, result.unique);
    const gaps = await call("discover_research_gaps", {
      ...ref,
      themes: ["classification", "prediction"],
    });
    assert.equal(gaps.screening.included, result.unique);
    assert(
      (await call("remove_research_index", { ...ref, confirm: true })).removed,
    );
    assert.equal(
      (await call("read_living_review", { review_name })).version,
      2,
    );
    assert.equal(
      (
        await call("remove_living_review", {
          review_name,
          revision: refresh.revision,
          confirm: true,
        })
      ).removed_versions,
      2,
    );
  }
  if (process.argv.includes("--quality")) {
    const result = await call("assess_research_quality", {
      ...design,
      identifier: "PMC1817752",
      outcome: "Citation rate",
      online: true,
    });
    assert.equal(result.doi, "10.1371/journal.pone.0000308");
    assert(result.paragraphs > 12);
    assert(result.criteria.some((c) => c.evidence.length));
    console.log(
      "Live quality",
      result.format,
      result.paragraphs,
      result.criteria.length,
      result.unresolved,
    );
  }
  if (process.argv.includes("--p4")) {
    const doi = "10.1371/journal.pone.0000308";
    const article = await call("analyze_full_text", {
      identifier: "PMC1817752",
      section: "results",
      query: "citations",
    });
    assert.equal(article.doi, doi);
    const quote = article.passages[0].excerpt.slice(0, 80).trim();
    const checked = await call("verify_citation", {
      doi,
      quote,
      first_author_family: "Piwowar",
      year: 2007,
      title:
        "Sharing Detailed Research Data Is Associated with Increased Citation Rate",
    });
    assert.equal(checked.status, "supplied_fields_match");
    assert.equal(checked.quotation.status, "located");
    const other = await call("verify_citation", {
      doi: "10.1177/1075547095016004003",
      citing_doi: doi,
    });
    assert.equal(other.reference.status, "listed");
    assert.equal(
      (await call("verify_citation", { doi, year: 1990 })).status,
      "metadata_mismatch",
    );
    const fallback = await call("verify_citation", {
      doi: "10.14454/qdd3-ps68",
    });
    assert.equal(fallback.sources.at(-1).registry, "DataCite");
    assert.equal(fallback.status, "doi_found");
    console.log(
      "P4 live",
      article.format,
      article.paragraphs,
      checked.status,
      checked.quotation.status,
      other.reference.status,
      fallback.status,
    );
  }
  if (process.argv.includes("--live")) {
    for (const query of ["rainfall", "squad"]) {
      const d = await call("discover_datasets", {
        query,
        online: true,
        include_unconfirmed: query === "rainfall",
        limit: 8,
      });
      console.log(
        query,
        [...new Set(d.results.map((r) => r.source))],
        d.warnings,
      );
      assert(
        d.results.some(
          (r) => r.source === (query === "rainfall" ? "zenodo" : "huggingface"),
        ),
      );
    }
    const live = await call("get_research_graph", {
      identifiers: ["10.1111/2041-210x.12674"],
      online: true,
    });
    console.log("Live graph", live.warnings, live.edges.length);
    assert(
      live.edges.some(
        (e) =>
          e.relation === "IsCitedBy" &&
          e.from === "https://doi.org/10.5061/dryad.d0gm2",
      ),
    );
    const net = await call("get_citation_network", {
      identifier: "10.1371/journal.pone.0000308",
      limit: 3,
    });
    assert(
      net.edges.some((e) => e.from === net.root) &&
        net.edges.some((e) => e.to === net.root),
    );
    console.log(
      "Citation network",
      net.nodes.length,
      net.edges.length,
      net.counts,
    );
    const audit = await call("check_reproducibility", {
      repository: "anoopjhn02-hue/open-research-hub",
      commit: "9528330cfa42f3797fb60b7cb6cd32981997b020",
    });
    assert.equal(audit.execution, "not_run");
    assert(
      audit.checks.some((c) => c.check === "lockfile" && c.status === "found"),
    );
    console.log(
      "Static checks",
      audit.commit,
      audit.checks.map((c) => c.status),
      audit.warnings,
    );
    const pair = await call("verify_research_links", {
      identifier: "10.1111/2041-210x.12674",
      dataset_doi: "10.5061/dryad.d0gm2",
    });
    assert.equal(pair.dataset.status, "registered_relation");
    const check = await call("verify_research_links", {
      identifier: "2409.06857",
      repository: "tigerchen52/awesome_role_of_small_models",
    });
    assert(
      ["repository_cites_paper", "reciprocal_reference"].includes(
        check.code.status,
      ),
    );
    console.log(pair.dataset.status, check.code.status);
    const repo = await call("check_repository_citation", {
      repository: "tigerchen52/awesome_role_of_small_models",
      identifier: "2409.06857",
    });
    console.log(repo.checks.map((c) => [c.path, c.status, c.match?.line]));
    assert(repo.checks.some((c) => c.match));
    const dryad = await call("get_research_assets", {
      identifier: "10.1111/2041-210x.12674",
    });
    console.log(
      dryad.assets.map((a) => [a.url, a.relations]),
      dryad.warnings,
    );
    assert(
      dryad.assets.some((a) => a.url === "https://doi.org/10.5061/dryad.d0gm2"),
    );
    const result = await call("get_research_assets", {
      identifier: "arXiv:2305.10403",
    });
    console.log(
      result.paper?.title,
      result.assets.map((a) => a.url),
      result.warnings,
    );
    assert(result.assets.some((a) => a.kind === "dataset"));
  }
} finally {
  await client.close();
  rmSync(home, { recursive: true, force: true });
}
