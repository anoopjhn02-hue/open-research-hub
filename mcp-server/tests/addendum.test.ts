import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIndex, readIndex } from "../src/multisource.js";
import {
  createLiving,
  historyLiving,
  readLiving,
  refreshLiving,
  removeLiving,
} from "../src/living.js";

const review_name = "Offline review",
  index_name = "QA sample",
  query = "rainfall";
const config = {
  index_name,
  query,
  sources: ["openalex", "europe_pmc", "crossref"] as (
    "openalex" | "europe_pmc" | "crossref"
  )[],
};
const rules = {
  review_name,
  index_name,
  query,
  exclude: ["editorial"],
  year_from: 2020,
};
const doi = (i: number) => "10.1234/" + i;
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hub-addendum-"));
  process.env.RESEARCH_HUB_HOME = dir;
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const work = (i: number, title = "Rainfall", year = 2021) => ({
    id: "https://openalex.org/W" + i,
    doi: doi(i),
    title,
    publication_date: year + "-01-01",
    authorships: [{ author: { display_name: "Ada Test" } }],
    open_access: { is_oa: true, oa_url: "https://example.org/" + i },
  });
  const state = {
    calls: 0,
    flagged: false,
    changed: false,
    total: 6 as number | undefined,
  };
  t.mock.method(globalThis, "fetch", async (input: string) => {
    state.calls++;
    const host = new URL(input).hostname;
    if (host === "api.openalex.org")
      return Response.json({
        meta: { count: state.total },
        results: [
          { ...work(1, "Rainfall & rivers: 20%"), is_retracted: state.changed },
          work(2, "Rainfall editorial"),
          work(3, "Snow"),
          work(4, "Rainfall", 2017),
          work(5, "Rainfall estimates"),
          ...(state.flagged ? [{ ...work(6), is_retracted: true }] : []),
        ],
      });
    if (host === "www.ebi.ac.uk")
      return Response.json({
        hitCount: 1,
        resultList: {
          result: [
            {
              id: "100",
              source: "MED",
              doi: doi(5),
              title: "Rainfall estimates",
              firstPublicationDate: "2021-01-01",
              isOpenAccess: "Y",
              commentCorrectionList: {
                commentCorrection: state.changed
                  ? [{ type: "Preprint of", source: "MED", id: "102" }]
                  : [],
              },
            },
          ],
        },
      });
    assert.equal(host, "api.crossref.org");
    return Response.json({
      message: {
        "total-results": 1,
        items: state.changed
          ? [
              {
                DOI: doi(20),
                "update-to": [
                  { DOI: doi(2), type: "retraction" },
                  { DOI: doi(3), type: "correction" },
                ],
              },
              {
                DOI: doi(4),
                relation: {
                  "is-preprint-of": [{ "id-type": "doi", id: doi(40) }],
                },
              },
            ]
          : [
              {
                DOI: doi(5),
                title: ["Rainfall estimates"],
                license: [
                  {
                    URL: "https://creativecommons.org/licenses/by/4.0/",
                    "content-version": "vor",
                    start: { timestamp: 1 },
                  },
                ],
              },
            ],
      },
    });
  });
  return state;
}

test("bounded provider counts survive storage, equal and unknown totals do not warn", async (t) => {
  const state = fixture(t);
  const index = await buildIndex(config);
  const stored = (await readIndex(index_name)).index;
  assert.equal(stored.sources[0].total_available, 6);
  assert.equal(stored.sources[0].sampled_count, 5);
  assert.match(stored.sources[0].coverage_warning ?? "", /narrow|split/i);
  assert.ok(stored.coverage_warning);
  for (const s of stored.sources.slice(1)) assert.ok(!s.coverage_warning);
  await createLiving(rules);
  assert.ok((await readLiving({ review_name })).coverage_warning);
  assert.ok((await historyLiving({ review_name })).results[0].coverage_warning);
  state.total = 5;
  const equal = await buildIndex({ ...config, revision: index.revision });
  assert.ok(!equal.coverage_warning);
  state.total = undefined;
  const unknown = await buildIndex({ ...config, revision: equal.revision });
  assert.ok(!unknown.coverage_warning);
  assert.equal(unknown.sources[0].total_available ?? null, null);
  await assert.rejects(buildIndex({ ...config, per_source: 51 }));
});
test("offline screening balances and included citations round trip", async (t) => {
  const state = fixture(t);
  await buildIndex(config);
  await createLiving(rules);
  const { exportReview } = await import("../src/exports.js");
  const before = state.calls;
  const result = await exportReview({ review_name, version: 1 });
  assert.deepEqual(await exportReview({ review_name }), result);
  assert.equal(state.calls, before);
  assert.deepEqual(
    [
      result.identified,
      result.duplicates_removed,
      result.screened,
      result.included,
    ],
    [7, 2, 5, 2],
  );
  assert.equal(result.excluded_by_reason.year, 1);
  assert.equal(result.excluded_by_reason.query, 1);
  assert.equal(result.excluded_by_reason.excluded_phrase, 1);
  assert.equal(
    Object.values(result.excluded_by_reason).reduce(
      (sum, next) => sum + next,
      0,
    ) + result.included,
    result.screened,
  );
  assert.match(result.markdown, /PRISMA/i);
  const expected = [
    { doi: doi(1), title: "Rainfall & rivers: 20%" },
    { doi: doi(5), title: "Rainfall estimates" },
  ];
  for (const records of [readBib(result.bibtex), readRIS(result.ris)])
    assert.deepEqual(
      records.sort((a, b) => a.doi.localeCompare(b.doi)),
      expected,
    );
});

test("new flagged work stays out with lead, previously sampled work remains for review", async (t) => {
  const state = fixture(t);
  state.flagged = true;
  const initial = await buildIndex(config);
  const before = await readIndex(index_name);
  assert.ok(!before.rows.some((r) => r.id === "doi:" + doi(6)));
  assert.ok(
    initial.integrity_leads?.some(
      (l) => l.kind === "retraction" && l.record_id === "doi:" + doi(6),
    ),
  );
  assert.ok(before.rows.some((r) => r.id === "doi:" + doi(1)));
  state.changed = true;
  const next = await buildIndex({ ...config, revision: initial.revision });
  const after = await readIndex(index_name);
  assert.ok(after.rows.some((r) => r.id === "doi:" + doi(1)));
  assert.ok(!after.rows.some((r) => r.id === "doi:" + doi(6)));
  assert.ok(
    next.integrity_leads?.some(
      (l) => l.kind === "retraction" && l.record_id === "doi:" + doi(1),
    ),
  );
});

test("refresh surfaces directional high priority leads even for filtered notices and preserves old versions", async (t) => {
  const state = fixture(t);
  const index = await buildIndex(config);
  const { revision } = await createLiving(rules);
  const historical = await readLiving({ review_name, version: 1 });
  state.changed = true;
  const updated = await buildIndex({ ...config, revision: index.revision });
  const living = await refreshLiving({ review_name, revision });
  for (const summary of [
    updated,
    living,
    (await historyLiving({ review_name })).results[0],
  ]) {
    const leads = summary.integrity_leads ?? [];
    assert.ok(leads.every((l) => l.priority === "high"));
    assert.ok(
      leads.some(
        (l) =>
          l.kind === "retraction" &&
          l.record_id === "doi:" + doi(1) &&
          l.source === "openalex",
      ),
    );
    assert.ok(
      leads.some(
        (l) =>
          l.kind === "retraction" &&
          l.record_id === "doi:" + doi(2) &&
          l.target_id === "doi:" + doi(20),
      ),
    );
    assert.ok(
      !leads.some(
        (l) => l.kind === "retraction" && l.record_id === "doi:" + doi(3),
      ),
    );
    assert.ok(
      leads.some(
        (l) =>
          l.kind === "published_version" &&
          l.record_id === "doi:" + doi(4) &&
          l.target_id === "doi:" + doi(40),
      ),
    );
    assert.ok(
      leads.some(
        (l) =>
          l.kind === "published_version" &&
          l.source === "europe_pmc" &&
          l.target_id?.endsWith("MED:102"),
      ),
    );
  }
  assert.deepEqual(await readLiving({ review_name, version: 1 }), historical);
});

test("matrix revision, links, escaping, and cascade on deletion", async (t) => {
  const state = fixture(t);
  await buildIndex(config);
  const { revision } = await createLiving(rules);
  const { saveMatrix, exportMatrix } = await import("../src/matrix.js");
  const before = state.calls;
  const ref = { review_name, version: 1 };
  const cell = {
    column: "Metric",
    value: '12, "quoted" | 15',
    citation: "[10.1234/1 | Page 2]",
  };
  const row = {
    record_id: "doi:10.1234/1",
    decision: "include",
    notes: "Check design",
    cells: [cell],
  };
  const data = { ...ref, revision, columns: ["Metric"], rows: [row] };
  for (const bad of [
    { rows: [row, row] },
    { columns: ["Metric", "Metric"] },
    { rows: [{ ...row, record_id: "doi:10.1234/999" }] },
    { rows: [{ ...row, cells: [{ ...cell, citation: "" }] }] },
  ])
    await assert.rejects(saveMatrix({ ...data, ...bad }));
  const saved = await saveMatrix(data);
  await assert.rejects(saveMatrix(data));
  const output = await exportMatrix(ref);
  assert.deepEqual(await exportMatrix(ref), output);
  assert.ok(output.csv.includes('"12, ""quoted"" | 15"'));
  assert.ok(
    output.csv.includes(row.record_id) && output.csv.includes(cell.citation),
  );
  assert.match(output.markdown, /12, "quoted" \\\| 15/);
  assert.match(output.mermaid, /Check design/);
  assert.match(output.mermaid, /-->/);
  const drawing = JSON.parse(output.excalidraw);
  assert.equal(drawing.type, "excalidraw");
  const ids = new Set(drawing.elements.map((e: any) => e.id));
  assert.equal(ids.size, drawing.elements.length);
  const arrows = drawing.elements.filter((e: any) => e.type === "arrow");
  assert.ok(arrows.length >= 2);
  for (const arrow of arrows)
    for (const end of [arrow.startBinding, arrow.endBinding])
      if (end) assert.ok(ids.has(end.elementId));
  assert.match(output.excalidraw, /Check design/);
  const next = await saveMatrix({
    ...data,
    matrix_revision: saved.matrix_revision,
  });
  assert.notEqual(next.matrix_revision, saved.matrix_revision);
  await assert.rejects(
    saveMatrix({ ...data, matrix_revision: saved.matrix_revision }),
  );
  await removeLiving({ review_name, revision, confirm: true });
  const again = await createLiving(rules);
  await assert.rejects(exportMatrix(ref));
  await saveMatrix({ ...data, revision: again.revision });
  assert.equal(state.calls, before);
});

// Independent parsers for the exported citation subset.
function readRIS(text: string) {
  return text
    .trim()
    .split(/^ER  -[ \t]*\r?$/m)
    .filter((s) => s.trim())
    .map((record) => {
      assert.match(record.trim(), /^TY  - \w+/);
      return {
        title: record.match(/^(?:TI|T1)  - (.+)$/m)![1],
        doi: record.match(/^DO  - (.+)$/m)![1],
      };
    });
}
function readBib(text: string) {
  return text
    .trim()
    .split(/^@/m)
    .filter(Boolean)
    .map((record) => {
      assert.match(record, /^\w+\{[^,]+,/);
      let depth = 0;
      for (const c of record.replace(/\\./g, "")) {
        if (c === "{") depth++;
        if (c === "}") depth--;
        assert.ok(depth >= 0);
      }
      assert.equal(depth, 0);
      const title = record
        .match(/^\s*title\s*=\s*\{(.+)\},?\s*$/im)![1]
        .replace(/\\([%&])/g, "$1");
      return { title, doi: record.match(/^\s*doi\s*=\s*\{(.+)\},?\s*$/im)![1] };
    });
}
