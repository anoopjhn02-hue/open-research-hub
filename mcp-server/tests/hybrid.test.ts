import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { paper } from "../src/clients.js";
import { createHybrid, hybridSchema, hybridSearch } from "../src/hybrid.js";
import { transaction } from "../src/personal.js";
import { assessQuality } from "../src/quality.js";

const doc = (
  id: string,
  title: string,
  abstract = "",
  domain = "engineering-climate",
) =>
  paper(
    { id, title, abstract, authors: [], link: "https://example.org/" + id },
    domain,
  );
const ids = (r: { results: { id: string }[] }) => r.results.map((x) => x.id);
test("BM25 uses unboosted frequency, average length, one vote per term and stable ID", () => {
  const search = createHybrid([
    doc("z", "river", "river"),
    doc("a", "river river"),
    doc("b", "river bank flood risk"),
    doc("q", ""),
  ]);
  const rows = search({ query: "river river", mode: "bm25" });
  assert.deepEqual(ids(rows), ["a", "z", "b"]);
  const idf = Math.log(1 + 1.5 / 3.5);
  assert.ok(Math.abs(rows.results[0].score - (idf * 4.4) / 3.2) < 1e-6);
  assert.ok(Math.abs(rows.results[2].score - (idf * 2.2) / 3.1) < 1e-6);
  assert.deepEqual(
    rows.results,
    search({ query: "river", mode: "bm25" }).results,
  );
  assert.deepEqual(ids(createHybrid([])({ query: "river" })), []);
});

test("fusion votes only once per ID per list, is one based and independent of pagination", () => {
  const corpus = Array.from({ length: 65 }, (_, i) =>
    doc("x" + String(i).padStart(2, "0"), "regional rainfall"),
  );
  const search = createHybrid([
    ...corpus,
    corpus[0],
    doc("y", "rainfall", "forecast", "computer-science"),
  ]);
  const query = "rainfall",
    lex = ids(search({ query, mode: "bm25", limit: 100 })).slice(0, 50),
    latent = ids(search({ query, mode: "semantic", limit: 100 })).slice(0, 50);
  const rank = (arr: string[], id: string) => arr.indexOf(id) + 1 || null;
  const vote = (n: number | null) => (n ? 1 / (60 + n) : 0);
  const expected = [...new Set([...lex, ...latent])]
    .map((id) => {
      const a = rank(lex, id),
        b = rank(latent, id);
      return { id, a, b, score: vote(a) + vote(b) };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const all = search({ query, limit: 100 });
  assert.deepEqual(
    ids(all),
    expected.map((x) => x.id),
  );
  for (const [i, r] of all.results.entries()) {
    assert.equal(r.bm25_rank, expected[i].a);
    assert.equal(r.semantic_rank, expected[i].b);
    assert.ok(Math.abs(r.score - expected[i].score) < 1e-6);
  }
  const page = search({ query, limit: 3 });
  assert.deepEqual(page.results, all.results.slice(0, 3));
  assert.equal(page.next_offset, 3);
  assert.deepEqual(
    search({ query, offset: 3, limit: 2 }).results,
    all.results.slice(3, 5),
  );
  assert.equal(search({ query, offset: all.results.length }).next_offset, null);
  assert.deepEqual(ids(search({ query, domain: "computer-science" })), ["y"]);
});

test("Unicode normalization, explicit aliases, rare terms and abstention", () => {
  const corpus = [
    doc("m", "Naïve rainfall estimates"),
    doc("c", "Kochi flood mapping Sentinel2"),
    doc("n", "Flood insurance models"),
  ];
  const search = createHybrid(corpus);
  const query = "naïve";
  assert.notEqual(query.normalize("NFD"), query);
  assert.equal(ids(search({ query: query.normalize("NFD") }))[0], "m");
  assert.deepEqual(
    search({ query }).results,
    search({ query: query.normalize("NFD") }).results,
  );
  const subset = createHybrid(corpus.slice(1));
  for (const q of ["inundation", "unknownzz", "the and a"]) {
    assert.deepEqual(ids(subset({ query: q })), []);
  }
  const expanded = subset({
    query: "inundation",
    aliases: ["flood", "Sentinel2"],
  });
  assert.equal(ids(expanded)[0], "c");
  assert.ok(expanded.unknown_terms.includes("inundation"));
  assert.ok(expanded.known_terms.includes("flood"));
  assert.ok(expanded.results[0].matched_terms.includes("sentinel2"));
  assert.equal(ids(subset({ query: "inundation Sentinel2" }))[0], "c");
});

test("hybrid MCP input rejects unbounded expansions and invalid combinations", async () => {
  for (const fields of [
    { limit: 26 },
    { limit: 0 },
    { offset: -1 },
    { aliases: [" "] },
    { aliases: ["x".repeat(81)] },
    { aliases: Array(6).fill("alias") },
    { mode: "remote" },
    { query: " " },
    { query: "x".repeat(241) },
  ])
    assert.equal(
      hybridSchema.safeParse({ query: "river", ...fields }).success,
      false,
    );
  await assert.rejects(async () =>
    hybridSearch({ query: "river", revision: randomUUID() }),
  );
});

test("offline named snapshot keeps integrity, warnings and revision safety without caching private data", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "hybrid-")),
    orig = process.env.RESEARCH_HUB_HOME;
  process.env.RESEARCH_HUB_HOME = home;
  t.after(() => {
    if (orig === undefined) delete process.env.RESEARCH_HUB_HOME;
    else process.env.RESEARCH_HUB_HOME = orig;
    rmSync(home, { recursive: true, force: true });
  });
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected network");
  });
  const index_name = "private",
    query = "rainfall",
    revision = randomUUID();
  const integrity_leads = [
    {
      record_id: "doi:10.1234/rain",
      kind: "retraction",
      source: "openalex",
      priority: "high",
    },
  ];
  await transaction(true, (db) => {
    db.exec(
      "CREATE TABLE research_indexes(name TEXT PRIMARY KEY,updated TEXT NOT NULL,info TEXT NOT NULL,data TEXT NOT NULL)",
    );
    db.prepare("INSERT INTO research_indexes VALUES(?,?,?,?)").run(
      index_name,
      "2025",
      "{}",
      JSON.stringify({
        index_name,
        query,
        revision,
        per_source: 1,
        updated: "2025",
        integrity_leads,
        batches: [
          {
            source: "openalex",
            status: "retained",
            total_available: 10,
            sampled_count: 1,
            entries: [
              {
                id: "doi:10.1234/rain",
                title: "Rainfall records",
                authors: [],
                rank: 1,
                doi: "10.1234/rain",
                url: "https://example.org/rain",
              },
            ],
          },
        ],
      }),
    );
  });
  const result = await hybridSearch({ query, index_name, revision });
  assert.deepEqual(ids(result), ["doi:10.1234/rain"]);
  assert.ok(result.coverage_warning);
  assert.equal(result.index?.partial, true);
  assert.deepEqual(result.integrity_leads, integrity_leads);
  await assert.rejects(async () =>
    hybridSearch({ index_name, query, revision: randomUUID() }),
  );
  await assert.rejects(async () =>
    hybridSearch({ index_name, query, domain: "computer-science" }),
  );
  await transaction(true, (db) => db.exec("DELETE FROM research_indexes"));
  await assert.rejects(async () =>
    hybridSearch({ query, index_name, revision }),
  );
  assert.equal(fetch.mock.callCount(), 0);
});

test("omission warnings stay near the appraisal cue", async () => {
  for (const [text, expected] of [
    ["External validation was omitted.", true],
    ["External validation was performed. The appendix was omitted.", false],
  ] as const) {
    const result = await assessQuality({
      study_design: "machine_learning",
      text,
    });
    assert.equal(
      result.criteria.find((c) => c.id === "validation")?.evidence[0]
        ?.possible_negation,
      expected,
    );
  }
});

test("alternatives preserve the top-ten disagreement across page boundaries without reranking", async () => {
  const corpus = Array.from({ length: 12 }, (_, i) =>
    doc("t" + i, "rainfall", "regional drought river weather data station"),
  );
  corpus.push(doc("b", "station", "rainfall rainfall rainfall rainfall"));
  const search = createHybrid(corpus);
  const query = "rainfall",
    options = { query, limit: 20 };
  const lexical = ids(search({ ...options, mode: "bm25" }));
  const semantic = ids(search({ ...options, mode: "semantic" }));
  const baseline = search(options);
  assert.equal(baseline.alternatives, undefined);
  const top = new Set(ids(baseline).slice(0, 10));
  const extra = new Set(
    [...lexical.slice(0, 10), ...semantic.slice(0, 10)].filter(
      (id) => !top.has(id),
    ),
  );
  assert.ok(extra.size > 0);
  const expected = baseline.results.flatMap(({ id, title, source }, i) =>
    extra.has(id)
      ? [
          {
            id,
            title,
            source,
            hybrid_rank: i + 1,
            bm25_rank: lexical.indexOf(id) + 1 || null,
            semantic_rank: semantic.indexOf(id) + 1 || null,
          },
        ]
      : [],
  );
  for (const page of [
    options,
    { query, limit: 1 },
    { query, limit: 2, offset: 10 },
    { query, offset: 20 },
  ]) {
    const enabled = search({ ...page, include_alternatives: true });
    assert.deepEqual(enabled.alternatives, expected);
    assert.deepEqual(enabled.results, search(page).results);
  }
  for (const mode of ["semantic", "bm25"] as const)
    await assert.rejects(
      async () => hybridSearch({ query, mode, include_alternatives: true }),
      /hybrid/i,
    );
});
