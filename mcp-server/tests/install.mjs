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
  const resources = (await client.listResources()).resources;
  assert.equal(resources.length, 6);
  const data = await client.callTool({
    name: "search_library",
    arguments: { limit: 1 },
  });
  assert(!data.isError);
  assert(data.structuredContent.total > 0);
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
