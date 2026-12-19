import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIndex } from "../src/multisource.js";
import { createLiving } from "../src/living.js";
import { exportReview } from "../src/exports.js";
import { verifyCitation } from "../src/citation.js";
import { integrity, crossrefRetractions } from "../src/integrity.js";
import { crossCheck } from "../src/opencitations.js";

const doi = "10.1234/work",
  notice = "10.1234/notice",
  citing_doi = "10.1234/citing";
const work = {
  DOI: doi,
  "updated-by": [
    { type: "retraction", DOI: notice, source: "publisher" },
    {
      type: "retraction",
      DOI: notice.toUpperCase(),
      source: "retraction-watch",
    },
    { type: "correction", DOI: citing_doi },
  ],
};
const update = {
  DOI: notice,
  "update-to": [{ type: "retraction", DOI: doi, source: "publisher" }],
};
test("retractions merge repeated sources and preserve notice direction", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json({ message: url.endsWith("work") ? work : update }),
  );
  const original = await verifyCitation({ doi });
  assert.equal(original.status, "doi_found");
  assert.equal(original.retraction_check.status, "lead");
  assert.deepEqual(original.retraction_check.roles, ["original"]);
  assert.equal(original.opencitations, undefined);
  assert.equal(calls.mock.callCount(), 1);
  assert.deepEqual(original.integrity_leads, [
    {
      kind: "retraction",
      priority: "high",
      source: "crossref",
      record_id: "doi:" + doi,
      target_id: "doi:" + notice,
      reported_by: ["publisher", "retraction-watch"],
    },
  ]);
  assert.deepEqual(
    integrity("crossref", [update, work]),
    original.integrity_leads,
  );
  const result = await verifyCitation({ doi: notice });
  assert.deepEqual(result.retraction_check.roles, ["notice"]);
  assert.equal(result.integrity_leads[0].record_id, "doi:" + doi);
  assert.equal(
    crossrefRetractions({ DOI: doi, "updated-by": [{}] }).partial,
    true,
  );
});
test("failed Crossref check stays unknown and invalid opts never query providers", async (t) => {
  const calls = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 404 }),
  );
  await assert.rejects(
    verifyCitation({ doi, opencitations: true }),
    /requires citing_doi/,
  );
  assert.equal(calls.mock.callCount(), 0);
  const result = await verifyCitation({ doi: "10.1234/unknown" });
  assert.equal(result.retraction_check.status, "unknown");
  assert.equal(result.retraction_check.partial, true);
});
test("independent outgoing pair requires explicit opt-in and both DOI tokens", async (t) => {
  const doi = "10.1234/pair";
  const edge = {
    citing: "omid:br/1 doi:" + citing_doi,
    cited: "doi:" + doi.toUpperCase() + " omid:br/2",
    oci: "01-02",
  };
  let rows = [edge];
  let url: string | undefined, options: RequestInit | undefined;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, opts: RequestInit) => {
      if (input.startsWith("https://api.crossref.org/"))
        return Response.json({
          message: { DOI: decodeURIComponent(input.split("/").at(-1)!) },
        });
      url = input;
      options = opts;
      return Response.json(rows);
    },
  );
  assert.equal(
    (await verifyCitation({ doi, citing_doi })).opencitations,
    undefined,
  );
  assert.equal(url, undefined);
  const result = await verifyCitation({ doi, citing_doi, opencitations: true });
  assert.equal(result.retraction_check.status, "not_observed");
  assert.equal(result.opencitations?.status, "listed");
  assert.equal(
    url,
    "https://api.opencitations.net/index/v2/references/doi:" + citing_doi,
  );
  assert.equal(options?.redirect, "error");
  rows = [
    { ...edge, citing: edge.citing + "extra" },
    { ...edge, cited: "doi:" + doi + "extended" },
  ];
  assert.equal((await crossCheck(citing_doi, doi)).status, "inconclusive");
});
test("bounded and unavailable results are never reported as listed", async (t) => {
  let response = new Response("x".repeat(1048577));
  t.mock.method(globalThis, "fetch", async () => response);
  assert.equal((await crossCheck(citing_doi, doi)).status, "inconclusive");
  response = new Response(null, { status: 429 });
  assert.equal((await crossCheck(citing_doi, doi)).status, "unavailable");
});
test("review exports replay both sides and attribution offline", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "hub-integrity-"));
  const previous = process.env.RESEARCH_HUB_HOME;
  process.env.RESEARCH_HUB_HOME = home;
  t.after(() => {
    if (previous === undefined) delete process.env.RESEARCH_HUB_HOME;
    else process.env.RESEARCH_HUB_HOME = previous;
    rmSync(home, { recursive: true, force: true });
  });
  const query = "Rainfall",
    index_name = "Integrity test",
    review_name = "Leads";
  const calls = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      message: {
        "total-results": 400,
        items: [
          work,
          update,
          {
            DOI: citing_doi,
            title: [query],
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
    }),
  );
  await buildIndex({ query, index_name, sources: ["crossref"] });
  await createLiving({ query, index_name, review_name });
  const count = calls.mock.callCount();
  const result = await exportReview({ review_name });
  assert.equal(calls.mock.callCount(), count);
  assert.equal(result.integrity_leads.length, 1);
  assert.ok(
    result.markdown.includes(
      "doi:" + doi + " → doi:" + notice + " via publisher, retraction-watch",
    ),
  );
  assert.match(result.integrity_warning, /Stored metadata only/);
  assert.match(result.coverage_warning ?? "", /narrow|split/i);
});
