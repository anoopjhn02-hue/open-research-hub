import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { domains } from "../dist/clients.js";
import { mentions } from "../dist/library.js";

const root =
  process.argv[2] ?? fileURLToPath(new URL("../../docs", import.meta.url));
const rows = [];
for (const domain of Object.keys(domains)) {
  const batch = JSON.parse(
    await readFile(resolve(root, "topics", domain, "latest.json"), "utf8"),
  );
  rows.push(...batch);
}
const stats = (list) => ({
  entries: list.length,
  unique: new Set(list.map((p) => p.id)).size,
  doi: list.filter((p) => p.doi).length,
  license: list.filter((p) => p.license).length,
  truncated: list.filter((p) => p.abstract?.endsWith("…")).length,
  arxivLinks: list.filter((p) => p.arxiv_url).length,
  papersWithLinks: list.filter((p) => mentions(p).length).length,
  repositories: new Set(
    list.flatMap((p) =>
      mentions(p)
        .map((a) => a.repository)
        .filter(Boolean),
    ),
  ).size,
  ...Object.fromEntries(
    ["github", "archive", "dataset", "model"].map((k) => [
      k,
      list.filter((p) => mentions(p).some((a) => a.kind === k)).length,
    ]),
  ),
});
console.log(
  JSON.stringify(
    {
      snapshot: stats(rows),
      withoutSavedReferences: stats(
        rows.map((p) => ({ ...p, reference_urls: [] })),
      ),
    },
    null,
    2,
  ),
);
