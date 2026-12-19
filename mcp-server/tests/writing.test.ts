import test from "node:test";
import assert from "node:assert/strict";
import { manuscript, vault } from "../src/writing.js";

const record = {
  doi: "https://doi.org/10.1234/ABC",
  title: "Rain & wind\nER  - injected",
  authors: ["Example, Dana"],
  year: 2023,
};

test("resolve only cited supplied papers in first-use order and preserve missing markers", async () => {
  const result = await manuscript({
    text: "[@DOI:10.1234/x] [@doi:10.1234/abc] [@doi:10.1234/ABC] [@doi:10.1234/z] [@doi:bad]",
    records: [
      record,
      { ...record, doi: "10.1234/abc" },
      { ...record, doi: "10.1234/x" },
      { ...record, doi: "10.1234/unused" },
    ],
  });
  assert.equal(
    result.text,
    "[@hub1] [@hub2] [@hub2] [@doi:10.1234/z] [@doi:bad]",
  );
  assert.deepEqual(result.resolved, [
    { doi: "10.1234/x", key: "hub1" },
    { doi: "10.1234/abc", key: "hub2" },
  ]);
  assert.deepEqual(
    result.unresolved.map((u) => u.reason),
    ["missing_record", "invalid_doi"],
  );
  assert.equal(result.ris.match(/^ER  -/gm)?.length, 2);
  assert.equal(result.bibtex.match(/@misc\{hub/g)?.length, 2);
  assert.ok(result.bibtex.includes("Rain \\& wind"));
  assert.ok(!result.ris.includes("unused"));
});

test("conflicting duplicates, invalid DOI and oversized batches do not silently resolve", async () => {
  const text = "[@doi:10.1234/abc]";
  const result = await manuscript({
    text,
    records: [record, { ...record, year: 2024 }, record],
  });
  assert.equal(result.text, text);
  assert.equal(result.unresolved[0].reason, "conflicting_records");
  assert.equal(result.bibtex + result.ris, "");
  await assert.rejects(
    manuscript({ text, records: [{ ...record, doi: "10.1234/../a" }] }),
  );
  await assert.rejects(
    manuscript({ text: text.repeat(251), records: [record] }),
  );
});

test("dry run only previews deterministic filenames, returned Markdown preserves provenance without active content", async () => {
  const item = {
    ...record,
    id: "../paper",
    title: "---\n![[unsafe]]",
    doi: "10.1234/abc(foo)",
    notes: "[run](javascript:boom)\n<script>",
    passages: [
      {
        source_id: "original",
        tag: "Table 3",
        page: 2,
        text: "Twelve participants.",
      },
    ],
  };
  const preview = await vault({ records: [item] });
  assert.equal(preview.dry_run, true);
  assert.deepEqual(Object.keys(preview.files[0]).sort(), ["path", "source_id"]);
  const { files } = await vault({ records: [item], dry_run: false });
  const file = files[0];
  assert.equal(file.path, preview.files[0].path);
  assert.match(file.path, /^paper-[0-9a-f]{24}\.md$/);
  assert.ok("content" in file && typeof file.content === "string");
  assert.match(file.content, /original · Table 3 · Page 2/);
  assert.match(file.content, /https:\/\/doi.org\/10.1234\/abc%28foo%29/);
  assert.doesNotMatch(file.content, /\[\[|---|<script>|javascript:/);
  await assert.rejects(vault({ records: [item, item] }));
});
