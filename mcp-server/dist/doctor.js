import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
// Exercise the installed executable and its packaged data, even from a different cwd.
export async function runDoctor() {
    let stage = "temporary workspace";
    try {
        const home = await mkdtemp(join(tmpdir(), "hub-doctor-"));
        try {
            stage = "stdio handshake";
            const client = new Client({ name: "hub-doctor", version: "1" });
            const transport = new StdioClientTransport({
                command: process.execPath,
                args: [fileURLToPath(new URL("./index.js", import.meta.url))],
                cwd: home,
                env: {
                    RESEARCH_HUB_HOME: home,
                    RESEARCH_HUB_TOOLSETS: process.env.RESEARCH_HUB_TOOLSETS || "all",
                },
                stderr: "ignore",
            });
            const options = { timeout: 20000 };
            async function call(name, args) {
                stage = name;
                const result = await client.callTool({ name, arguments: args }, undefined, options);
                assert(!result.isError && result.structuredContent);
                return result.structuredContent;
            }
            try {
                await client.connect(transport, options);
                const server = client.getServerVersion();
                assert(server?.name === "open-research-hub" && server.version);
                stage = "tool and resource discovery";
                const { tools } = await client.listTools({}, options);
                const { resources } = await client.listResources({}, options);
                assert(resources.length && tools.some((t) => t.name === "search_library"));
                const { total: papers, results } = await call("search_library", {
                    limit: 1,
                });
                assert(typeof papers === "number" &&
                    papers > 0 &&
                    Array.isArray(results) &&
                    results[0]?.id);
                const plan = await call("plan_research_workflow", { goal: "project" });
                assert(plan.status === "ready" && plan.next);
                for (const style of ["apa", "mla", "ieee"]) {
                    const { bibliography } = await call("format_citations", {
                        style,
                        items: [
                            {
                                id: "demo",
                                title: "Campus sound",
                                authors: [{ family: "Morgan", given: "Alex" }],
                                year: 2024,
                                venue: "Example Journal",
                            },
                        ],
                    });
                    assert(Array.isArray(bibliography) && bibliography[0]?.includes("Morgan"));
                }
                stage = "shutdown";
                return {
                    ok: true,
                    version: server.version,
                    node: process.versions.node,
                    tools: tools.length,
                    resources: resources.length,
                    papers,
                    checks: [
                        "stdio",
                        "search_library",
                        "plan_research_workflow",
                        "format_citations",
                    ],
                };
            }
            finally {
                // The SDK closes stdin and bounds shutdown with TERM and KILL fallbacks.
                await transport.close();
            }
        }
        finally {
            await rm(home, { recursive: true, force: true, maxRetries: 3 });
        }
    }
    catch {
        // Never include environment, filesystem paths, tool payloads or child logs.
        throw new Error("Offline diagnostic failed during " + stage + ".");
    }
}
