import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const client = new Client({ name: "smoke", version: "1" });
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ["dist/index.js"],
  }),
);
try {
  const doi = "10.1371/journal.pone.0000308";
  for (const [name, args] of [
    ["get_latest_by_domain", { domain: "computer-science", limit: 2 }],
    ["get_paper_details", { identifier: doi }],
    [
      "get_open_access_fulltext",
      { pmcid_or_arxiv_id: "PMC1851732", max_chars: 1000 },
    ],
    [
      "search_papers",
      { query: "machine learning", domain: "computer-science", limit: 4 },
    ],
    ["get_citations_and_related", { doi, limit: 2 }],
  ]) {
    const r = await client.callTool({ name, arguments: args }, undefined, {
      timeout: 110000,
    });
    if (r.isError) {
      console.log(name, r.content[0].text);
      process.exitCode = 1;
      continue;
    }
    const value = JSON.parse(r.content[0].text);
    const check =
      value.results?.length ||
      value.citing?.length ||
      value.text?.length ||
      value.title ||
      value.length;
    console.log(
      name,
      check,
      value.warnings || value.kind || "",
      value.related?.length ?? "",
    );
    if (!check) process.exitCode = 1;
  }
} finally {
  await client.close();
}
