import { test } from "node:test";
import assert from "node:assert/strict";
import { sections } from "../src/clients.js";
import { request } from "../src/http.js";
import { search } from "../src/tools.js";

test("XML keeps headings and inline text and excludes references", () => {
  const s = sections(
    "<article><front><abstract><p>Summary</p></abstract></front><body><sec><title>Methods</title><p>A <italic>test</italic> result.</p></sec></body><back><ref-list>omit</ref-list></back></article>",
  );
  assert.match(s, /## Abstract/);
  assert.match(s, /## Methods/);
  assert.match(s, /A test result/);
  assert.doesNotMatch(s, /omit/);
});
test("retry 429 and cache the successful response", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++calls === 1 ? new Response("", { status: 429 }) : new Response("done"),
  );
  const url = "https://example.org/metadata";
  assert.equal(await request(url, {}, async () => {}), "done");
  assert.equal(await request(url), "done");
  assert.equal(calls, 2);
});
test("health uses two sources and deduplicates DOI", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(new URL(url).hostname);
    return Response.json(
      url.includes("openalex")
        ? {
            results: [
              {
                open_access: { is_oa: true },
                authorships: [],
                title: "Example",
                doi: "https://doi.org/10.1234/abc",
              },
            ],
          }
        : {
            resultList: {
              result: [
                { isOpenAccess: "Y", title: "Example", doi: "10.1234/ABC" },
              ],
            },
          },
    );
  });
  const data = await search({ query: "heart", domain: "health-medicine" });
  assert.deepEqual(urls, ["api.openalex.org", "www.ebi.ac.uk"]);
  assert.equal(data.results.length, 1);
  assert.deepEqual(data.warnings, []);
});
import { article } from "../src/pmc.js";
test("PMC fallback returns only the requested OA article and caps the text", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("ebi.ac.uk")
      ? new Response("", { status: 503 })
      : Response.json([
          {
            documents: [
              {
                id: "unknown",
                passages: [
                  {
                    infons: {
                      section_type: "METHODS",
                      "article-id_pmcid": "PMC1234",
                    },
                    text: "Example paragraph.",
                  },
                ],
              },
            ],
          },
        ]),
  );
  const value = await article("PMC1234", 18);
  assert.equal(value.kind, "BioC");
  assert.equal(value.text.length, 18);
  assert.equal(value.truncated, true);
  await assert.rejects(() => article("PMC4321", 10));
});
