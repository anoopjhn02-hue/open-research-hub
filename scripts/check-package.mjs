// Read npm pack --json output from stdin. Never install, upload or execute it here.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import manifest from "../package.json" with { type: "json" };
import registry from "../server.json" with { type: "json" };

const [pack] = JSON.parse(fs.readFileSync(0, "utf8"));
assert.equal(pack.name, manifest.name);
assert.equal(pack.version, manifest.version);
const repository = "anoopjhn02-hue/open-research-hub";
assert.equal(manifest.repository, "github:" + repository);
assert.equal(manifest.mcpName, "io.github." + repository);
assert.equal(registry.repository.source, "github");
assert.equal(registry.repository.url, "https://github.com/" + repository);
assert.equal(registry.name, manifest.mcpName);
assert.equal(registry.version, pack.version);
assert.equal(registry.packages.length, 1);
const [entry] = registry.packages;
assert.equal(entry.registryType, "npm");
assert.equal(entry.transport.type, "stdio");
assert.equal(entry.identifier, pack.name);
assert.equal(entry.version, pack.version);
assert.equal(pack.filename, pack.name + "-" + pack.version + ".tgz");
const files = new Set(pack.files.map((f) => f.path));
for (const file of files) {
  assert(
    !/(^|\/)\.|\.(pdf|sqlite.*|db|pem|key|env|tgz|pptx)$/i.test(file),
    "Unexpected private or generated file",
  );
  assert(
    !path.isAbsolute(file) && !file.includes("\\") && !file.includes(".."),
  );
  assert(
    /^(?:[\w-]+\.md|[\w-]+\.jsonl|LICENSE|package\.json|server\.json|review-studio\.html|QUALITY-CANDIDATES\.tsv|docs\/topics\/[\w-]+\/latest\.json|docs\/(?:demo|feedback|install|quick-start|beta|beta-dashboard|join|pilot-planner)\.html|assets\/(?:research-hub|workflow)\.svg|mcp-server\/dist\/[\w-]+\.(?:js|json)|examples\/[\w-]+\.json|csl\/[\w-]+\.(?:csl|xml|md))$/.test(
      file,
    ),
    "Review unexpected package path " + file,
  );
}
for (const file of [
  manifest.bin[manifest.name],
  "mcp-server/dist/doctor.js",
  "server.json",
  "LICENSE",
  "csl/NOTICE.md",
  "csl/apa.csl",
  "csl/ieee.csl",
  "csl/modern-language-association.csl",
  "csl/locales-en-US.xml",
  "assets/research-hub.svg",
  "assets/workflow.svg",
  "P60-RESEARCH.md",
  "PROVIDERS.md",
  "mcp-server/dist/fields.json",
  "P61-RESEARCH.md",
  "P61-GUIDE.md",
  "P62-RESEARCH.md",
  "docs/install.html",
  "docs/feedback.html",
  "docs/beta.html",
  "docs/beta-dashboard.html",
  "P67-KIT.md",
  "P68-OUTREACH.md",
  "P68-RESEARCH.md",
  "docs/join.html",
  "docs/pilot-planner.html",
  "P67-RESEARCH.md",
  "docs/quick-start.html",
  "docs/demo.html",
  "CHANGELOG.md",
  ...Object.keys(
    JSON.parse(fs.readFileSync("mcp-server/dist/domains.json", "utf8")),
  ).map((d) => "docs/topics/" + d + "/latest.json"),
])
  assert(files.has(file), "Missing " + file);
const archive = fs.readFileSync(pack.filename);
assert.equal(
  "sha512-" + createHash("sha512").update(archive).digest("base64"),
  pack.integrity,
);
console.log(
  pack.filename,
  files.size,
  "files",
  "SHA256",
  createHash("sha256").update(archive).digest("hex"),
);
