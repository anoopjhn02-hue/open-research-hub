import { test, beforeEach, after, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIndex, readIndex, dropIndex } from "../src/multisource.js";
import {
  createLiving,
  historyLiving,
  readLiving,
  refreshLiving,
  listLiving,
  removeLiving,
} from "../src/living.js";

const root = mkdtempSync(join(tmpdir(), "hub-living-"));
beforeEach(() => {
  process.env.RESEARCH_HUB_HOME = mkdtempSync(join(root, "case-"));
});
after(() => rmSync(root, { recursive: true, force: true }));

const review_name = "Monsoon watch",
  index_name = "Weather",
  query = "Indian monsoon";
const baseline = {
  review_name,
  index_name,
  query: "rainfall",
  exclude: ["editorial"],
  year_from: 2020,
  themes: ["regional"],
  interval_days: 14,
};
function work(key: string, title = "Regional rainfall", year = 2022) {
  return {
    id: "https://openalex.org/W" + key,
    doi: "https://doi.org/10.1234/" + key,
    title,
    authorships: [{ author: { display_name: "Ada Tester" } }],
    publication_date: year + "-04-01",
    open_access: { is_oa: true, oa_url: "https://example.org/" + key },
    best_oa_location: { license: "cc-by" },
    abstract_inverted_index: { Results: [0], showed: [1], variation: [2] },
  };
}
async function seed(t: TestContext, withPMC = false) {
  const state = {
    calls: 0,
    alexDown: false,
    pmcDown: false,
    works: [
      work("1"),
      work("2"),
      work("3", "Rainfall editorial"),
      work("4", "Wind"),
      work("5", "Rainfall", 2019),
    ],
  };
  t.mock.method(globalThis, "fetch", async (input: string) => {
    state.calls++;
    const url = new URL(input);
    if (url.hostname === "api.openalex.org") {
      assert.equal(url.searchParams.get("search"), query);
      return state.alexDown
        ? new Response("", { status: 503 })
        : Response.json({ results: state.works });
    }
    assert.equal(url.hostname, "www.ebi.ac.uk");
    return state.pmcDown
      ? new Response("", { status: 503 })
      : Response.json({
          resultList: {
            result: [
              {
                id: "234",
                source: "MED",
                isOpenAccess: "Y",
                doi: "10.1234/6",
                title: "Local rainfall",
                firstPublicationDate: "2022-03-01",
                license: "CC BY",
                abstractText: "Results showed seasonal patterns.",
              },
            ],
          },
        });
  });
  const index = await buildIndex({
    index_name,
    query,
    sources: withPMC ? ["openalex", "europe_pmc"] : ["openalex"],
    per_source: 30,
  });
  return { index, state };
}

test("creation and historical reads stay local and freeze the screening criteria", async (t) => {
  const { index, state } = await seed(t);
  const first = await createLiving({
    ...baseline,
    index_revision: index.revision,
  });
  assert.equal(first.version, 1);
  assert.equal(first.screening.included, 2);
  assert.equal(first.interval_days, 14);
  assert.equal(first.due, false);
  assert.equal((await listLiving({ due_only: true })).results.length, 0);
  assert.equal((await listLiving({})).results.length, 1);
  await assert.rejects(createLiving(baseline));
  const original = await readLiving({ review_name, version: 1 });
  assert.equal(state.calls, 1);
  state.works = [
    work("1", "Regional rainfall revised"),
    work("7"),
    work("8", "Rainfall editorial"),
    work("9", "Wind"),
    work("10", "Rainfall", 2018),
  ];
  const next = await refreshLiving({ review_name, revision: first.revision });
  assert.equal(next.version, 2);
  assert.equal(next.screening.included, 2);
  const timeline = await historyLiving({ review_name, limit: 1 });
  assert.equal(timeline.next_offset, 1);
  assert.equal(timeline.results.length, 1);
  const latest = timeline.results[0];
  assert.equal(latest.version, 2);
  assert.equal(latest.revision, next.revision);
  assert.equal(latest.included, 2);
  assert.equal(latest.partial, false);
  assert.equal(latest.added, 1);
  assert.equal(latest.changed, 1);
  assert.equal(latest.no_longer_seen, 1);
  const earlier = await historyLiving({
    review_name,
    offset: timeline.next_offset,
    limit: 1,
  });
  assert.equal(earlier.results[0].version, 1);
  assert.equal(earlier.results[0].revision, first.revision);
  assert.equal(earlier.next_offset, null);
  assert.deepEqual(next.changes.added, ["doi:10.1234/7"]);
  assert.deepEqual(next.changes.changed, ["doi:10.1234/1"]);
  assert.deepEqual(next.changes.no_longer_seen, ["doi:10.1234/2"]);
  assert.deepEqual(
    (await readLiving({ review_name, version: 1 })).evidence,
    original.evidence,
  );
  assert.equal((await readLiving({ review_name })).version, 2);
  assert.equal((await readIndex(index_name)).index.revision, index.revision);
  assert.equal(state.calls, 2);
});

test("refresh retains unavailable providers and an all-provider failure preserves the last version", async (t) => {
  const { state } = await seed(t, true);
  const first = await createLiving(baseline);
  assert.equal(first.screening.included, 3);
  state.pmcDown = true;
  const next = await refreshLiving({ review_name, revision: first.revision });
  assert(next.index.partial);
  assert.equal(
    next.index.sources.find((s) => s.source === "europe_pmc")?.status,
    "retained",
  );
  assert.equal(next.screening.included, 3);
  assert.deepEqual(next.changes.no_longer_seen, []);
  state.alexDown = true;
  await assert.rejects(refreshLiving({ review_name, revision: next.revision }));
  assert.equal((await readLiving({ review_name })).revision, next.revision);
});

test("diff spans all included records independently of pagination and provider rank", async (t) => {
  const { state } = await seed(t);
  const first = await createLiving(baseline);
  state.works = Array.from({ length: 22 }, (_, i) => work(String(100 + i)));
  const second = await refreshLiving({ review_name, revision: first.revision });
  assert.equal(second.changes.added.length, 22);
  assert.equal((await readLiving({ review_name, limit: 10 })).next_offset, 10);
  assert.equal(
    (await readLiving({ review_name, offset: 20, limit: 10 })).evidence.length,
    2,
  );
  state.works.reverse();
  const third = await refreshLiving({ review_name, revision: second.revision });
  assert.deepEqual(third.changes, {
    added: [],
    changed: [],
    no_longer_seen: [],
  });
});

test("competing refreshes cannot overwrite history and stale deletion fails", async (t) => {
  const { index } = await seed(t);
  const first = await createLiving(baseline);
  const ref = { review_name, revision: first.revision };
  const updates = await Promise.allSettled([
    refreshLiving(ref),
    refreshLiving(ref),
  ]);
  assert.equal(updates.filter((u) => u.status === "fulfilled").length, 1);
  const latest = await readLiving({ review_name });
  assert.equal(latest.version, 2);
  await assert.rejects(removeLiving({ ...ref, confirm: true }));
  await assert.rejects(refreshLiving(ref));
  const removed = await removeLiving({
    review_name,
    revision: latest.revision,
    confirm: true,
  });
  assert(removed.removed);
  await assert.rejects(readLiving({ review_name, version: 1 }));
  assert.equal((await readIndex(index_name)).index.revision, index.revision);
});

test("reviews remain readable and refreshable after deleting the source index", async (t) => {
  const { index } = await seed(t);
  const first = await createLiving(baseline);
  await dropIndex({ index_name, revision: index.revision, confirm: true });
  assert.equal((await readLiving({ review_name })).screening.included, 2);
  const second = await refreshLiving({ review_name, revision: first.revision });
  assert.equal(second.version, 2);
});

test("due filter tracks source date and only the newest review version", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 0, 1) });
  await seed(t);
  t.mock.timers.tick(14 * 86400000);
  const first = await createLiving(baseline);
  assert(first.due);
  const due = await listLiving({ due_only: true });
  assert.equal(due.results[0].revision, first.revision);
  const second = await refreshLiving({ review_name, revision: first.revision });
  assert(!second.due);
  assert.equal((await listLiving({ due_only: true })).results.length, 0);
  assert.equal((await listLiving({})).results.length, 1);
});

test("rejects stale index revisions, invalid protocols and unknown versions", async (t) => {
  const { index } = await seed(t);
  await buildIndex({ index_name, query, revision: index.revision });
  await assert.rejects(
    createLiving({ ...baseline, index_revision: index.revision }),
  );
  await assert.rejects(createLiving({ ...baseline, year_to: 2000 }));
  assert.equal((await listLiving({})).results.length, 0);
  await createLiving(baseline);
  await assert.rejects(readLiving({ review_name, version: 999 }));
});
