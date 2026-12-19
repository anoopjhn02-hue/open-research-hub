import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble, researchGraph } from "../src/graph.js";
import { citationNetwork } from "../src/network.js";
import { scan, reproducibility } from "../src/reproducibility.js";
import { paper } from "../src/clients.js";

test("graph merges shared repository nodes without treating names as people", () => {
  const record = (id: string) => ({
    identifier: id,
    paper: paper(
      {
        id,
        title: id,
        authors: ["A Scholar"],
        link: "https://example.org/" + id,
        source: "arxiv",
      },
      "computer-science",
    ),
    assets: [
      {
        kind: "github" as const,
        repository: "Example/Repo",
        url: "https://github.com/Example/Repo",
        evidence: "Mentioned in abstract",
      },
      {
        kind: "dataset" as const,
        url: "https://huggingface.co/datasets/owner/example",
        relationship: "card_cites" as const,
        evidence: "Card cites arxiv:" + id,
      },
    ],
    warnings: [],
    providers: [],
    caveat: "",
  });
  const g = assemble([record("A"), record("A"), record("B")], 5);
  assert.equal(g.nodes.filter((n) => n.kind === "github").length, 1);
  assert.equal(g.nodes.filter((n) => n.kind === "author_name").length, 1);
  assert.equal(g.edges.filter((e) => e.relation === "mentions").length, 2);
  assert(g.edges.some((e) => e.relation === "card_cites" && e.to === "A"));
  assert(
    g.edges.every(
      (e) =>
        e.source &&
        g.nodes.some((n) => n.id === e.from) &&
        g.nodes.some((n) => n.id === e.to),
    ),
  );
});
test("unknown local paper does not trigger live search", async (t) => {
  const f = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected query");
  });
  const g = await researchGraph({ identifiers: ["not-in-snapshot"] });
  assert(g.warnings.length);
  assert.equal(g.edges.length, 0);
  assert.equal(f.mock.callCount(), 0);
});
const url = (n: number) => "https://openalex.org/W" + n;
const work = (n: number, refs: number[] = []) => ({
  id: url(n),
  title: "Work " + n,
  open_access: { is_oa: true },
  is_retracted: false,
  referenced_works: refs.map(url),
});
test("citation edges follow actual references and omit retractions, self citations and mismatches", async (t) => {
  t.mock.method(globalThis, "fetch", async (raw: string) => {
    const f = new URL(raw).searchParams.get("filter");
    if (!f) return Response.json(work(11, [12, 12, 11, 14]));
    return Response.json({
      results: f.startsWith("cites:")
        ? [
            work(13, [11, 12]),
            work(15),
            { ...work(16, [11]), open_access: { is_oa: false } },
          ]
        : [work(12), { ...work(14), is_retracted: true }],
    });
  });
  const g = await citationNetwork({ identifier: "W11" });
  assert.equal(g.nodes.length, 3);
  assert.equal(g.edges.length, 3);
  assert(g.edges.some((e) => e.from === url(11) && e.to === url(12)));
  assert(g.edges.some((e) => e.from === url(13) && e.to === url(11)));
  assert(g.edges.some((e) => e.from === url(13) && e.to === url(12)));
  assert(g.warnings.length);
});
test("partial provider outage does not erase valid outgoing links", async (t) => {
  t.mock.method(globalThis, "fetch", async (raw: string) => {
    const f = new URL(raw).searchParams.get("filter");
    if (!f) return Response.json(work(21, [22]));
    return f.startsWith("cites:")
      ? new Response("", { status: 503 })
      : Response.json({ results: [work(22)] });
  });
  const g = await citationNetwork({ identifier: "W21" });
  assert.equal(g.counts.incoming.status, "unavailable");
  assert.equal(g.edges.length, 1);
  assert.equal(g.edges[0].direction, "outgoing");
});
test("reject non-OA seed", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ...work(31), open_access: { is_oa: false } }),
  );
  await assert.rejects(citationNetwork({ identifier: "W31" }));
});
test("truncation, symlinks and vendored artifacts do not create false positives", () => {
  const checks = scan(
    [
      "vendor/package-lock.json",
      "node_modules/s/requirements.txt",
      "tests/test_run.py",
      "LICENSE",
    ].map((path) => ({
      path,
      type: "blob",
      mode: path === "LICENSE" ? "120000" : "100644",
    })),
    true,
  );
  assert.equal(checks.find((c) => c.check === "tests")?.status, "found");
  assert(
    checks
      .filter((c) => c.check !== "tests")
      .every((c) => c.status === "unknown"),
  );
});
test("pin the tree and README to a single revision and expose only evidence", async (t) => {
  const sha = "a".repeat(40),
    tree = "b".repeat(40);
  t.mock.method(globalThis, "fetch", async (raw: string) => {
    const u = new URL(raw);
    if (u.pathname.endsWith("/commits"))
      return Response.json([{ sha, commit: { tree: { sha: tree } } }]);
    if (u.pathname.endsWith(tree))
      return Response.json({
        sha: tree,
        truncated: false,
        tree: [{ path: "requirements.txt", mode: "100644", type: "blob" }],
      });
    if (u.pathname.endsWith("/readme")) {
      assert.equal(u.searchParams.get("ref"), sha);
      return Response.json({
        html_url: "https://github.com/o/demo/blob/" + sha + "/README.md",
        encoding: "base64",
        content: Buffer.from(
          "Never echo this\npython run.py --seed 4\narXiv:2409.06857",
        ).toString("base64"),
      });
    }
    return Response.json({
      full_name: "o/demo",
      private: false,
      default_branch: "main",
    });
  });
  const report = await reproducibility({
    repository: "o/demo",
    identifier: "2409.06857",
  });
  assert.equal(report.commit, sha);
  assert.equal(report.execution, "not_run");
  assert(
    report.readme.signals.some(
      (s) => s.signal === "paper_identifier" && s.line === 3,
    ),
  );
  assert(!JSON.stringify(report).includes("Never echo"));
  await assert.rejects(reproducibility({ repository: "o/.." }));
});
test("DataCite direction and provenance survive graph assembly even when paper metadata is missing", () => {
  const g = assemble(
    [
      {
        identifier: "10.2222/missing",
        paper: null,
        warnings: ["Paper metadata unavailable"],
        providers: ["DataCite"],
        caveat: "",
        assets: [
          {
            kind: "dataset",
            source: "DataCite",
            url: "https://doi.org/10.5555/dataset",
            metadata_url: "https://api.datacite.org/dois/10.5555/dataset",
            relations: ["IsCitedBy"],
            evidence: "registered",
          },
        ],
      },
    ],
    5,
  );
  assert.equal(g.edges.length, 1);
  assert.equal(g.edges[0].from, "https://doi.org/10.5555/dataset");
  assert.equal(g.edges[0].to, "doi:10.2222/missing");
  assert.equal(g.edges[0].relation, "IsCitedBy");
  assert.equal(
    g.edges[0].source,
    "https://api.datacite.org/dois/10.5555/dataset",
  );
  assert.equal(g.nodes[0].kind, "unresolved_paper");
});
test("DataCite retries a transient timeout once and preserves the resulting direction", async (t) => {
  const { dataCite } = await import("../src/evidence.js");
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++attempts === 1) throw new DOMException("timed out", "TimeoutError");
    return Response.json({
      data: [
        {
          id: "10.1234/data",
          attributes: {
            types: { resourceTypeGeneral: "Dataset" },
            relatedIdentifiers: [
              {
                relatedIdentifierType: "DOI",
                relatedIdentifier: "10.9999/retry",
                relationType: "IsSupplementTo",
              },
            ],
          },
        },
      ],
    });
  });
  const r = await dataCite("10.9999/retry", 1);
  assert.equal(attempts, 2);
  assert.deepEqual(r.matches[0].relations, ["IsSupplementTo"]);
});
