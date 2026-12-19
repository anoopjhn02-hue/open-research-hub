import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
const spec = process.argv[2];
if (!spec) throw Error("Pass an npm tarball path or release URL");
const client = new Client({ name: "installation-test", version: "1" });
const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", spec],
  env: { ...process.env },
});
try {
  await client.connect(transport, { timeout: 120000 });
  const { tools } = await client.listTools();
  assert(tools.some((t) => t.name === "verify_research_links"));
  for (const name of [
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
}
