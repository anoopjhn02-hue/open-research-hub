import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const client = new Client({ name: "library-smoke", version: "1" });
const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
await client.connect(
  new StdioClientTransport({ command: process.execPath, args: [entry] }),
);
try {
  const tools = await client.listTools(),
    { resources } = await client.listResources();
  assert.equal(resources.length, 6);
  const prompt = await client.getPrompt({
    name: "study_paper",
    arguments: { identifier: "2409.06857" },
  });
  assert(
    prompt.messages[0].content.text.includes("preferred conversation language"),
  );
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
  const papers = await call("search_library", { asset: "github" });
  console.log(papers.total, "papers mentioning GitHub");
  if (papers.results.length) {
    const p = papers.results[0];
    const result = await call("get_research_assets", {
      identifier: p.id,
      online: false,
    });
    assert.equal(result.paper.id, p.id);
    assert(result.assets.some((a) => a.repository));
    console.log(result.assets[0].repository);
  }
  if (process.argv.includes("--live")) {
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
}
