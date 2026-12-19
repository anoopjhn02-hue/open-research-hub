import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import manifest from "../package.json" with { type: "json" };

test("the packaged doctor exercises local stdio without disclosing or using the caller's data directory", () => {
  const root = mkdtempSync(join(tmpdir(), "hub doctor test "));
  try {
    const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
    const result = spawnSync(process.execPath, [entry, "--doctor"], {
      cwd: root,
      encoding: "utf8",
      timeout: 60000,
      env: {
        ...process.env,
        RESEARCH_HUB_HOME: root,
        OPENALEX_API_KEY: "fictional-key-marker",
      },
    });
    assert.equal(result.status, 0);
    assert(
      ![root, "fictional-key-marker"].some((s) =>
        (result.stdout + result.stderr).includes(s),
      ),
    );
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.version, manifest.version);
    assert(report.tools > 0 && report.resources > 0 && report.papers > 0);
    assert.deepEqual(report.checks, [
      "stdio",
      "search_library",
      "plan_research_workflow",
      "format_citations",
    ]);
    assert.deepEqual(readdirSync(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
