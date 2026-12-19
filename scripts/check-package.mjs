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
assert.equal(registry.name, manifest.mcpName);
assert.equal(registry.packages[0].identifier, pack.name);
assert.equal(registry.packages[0].version, pack.version);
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
    /^(?:[\w-]+\.md|[\w-]+\.jsonl|LICENSE|package\.json|server\.json|review-studio\.html|QUALITY-CANDIDATES\.tsv|docs\/topics\/[\w-]+\/latest\.json|docs\/(?:demo|feedback)\.html|assets\/(?:research-hub|workflow)\.svg|mcp-server\/dist\/[\w-]+\.(?:js|json)|examples\/[\w-]+\.json|csl\/[\w-]+\.(?:csl|xml|md))$/.test(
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
  "P60-VIDEO.md",
  "P61-RESEARCH.md",
  "P61-GUIDE.md",
  "docs/feedback.html",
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
