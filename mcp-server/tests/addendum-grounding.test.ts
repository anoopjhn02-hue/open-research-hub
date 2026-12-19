import test from "node:test";
import assert from "node:assert/strict";
import { passages, parseJats, parsePdf } from "../src/passages.js";

function pdfFixture() {
  const stream = "BT /F1 14 Tf 72 620 Td (Sample size 120) Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] /MediaBox [0 0 612 792] >>",
    "<< /Type /Page /Parent 2 0 R /Resources << >> >>",
    "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
  ];
  let raw = "%PDF-1.4\n";
  let xref = "xref\n0 7\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    xref += String(raw.length).padStart(10, "0") + " 00000 n \n";
    raw += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  });
  return new TextEncoder().encode(
    raw +
      xref +
      "trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n" +
      raw.length +
      "\n%%EOF\n",
  );
}
test("offline JATS mixed content and PDF page provenance", async (t) => {
  const blocked = t.mock.method(globalThis, "fetch", async () => {
    throw Error("offline");
  });
  const xml =
    '<article><front><article-meta><article-id pub-id-type="pmc">1234</article-id></article-meta></front><body><p>Opening description.</p><sec><title>Methods</title><sec><title>Participants</title><p>Sample <italic>size</italic> 120</p><p>' +
    "long text ".repeat(230) +
    "</p></sec></sec></body><back><p>Ignore me</p></back></article>";
  const chunks = await parseJats(xml, "PMC1234");
  assert.ok(chunks.some((c) => c.text.includes("Opening description")));
  assert.ok(
    chunks.some(
      (c) =>
        c.text.includes("Sample size 120") &&
        /^\[PMC1234 \| .*Participants\]$/.test(c.tag),
    ),
  );
  assert.ok(
    chunks.every((c) => c.text.length <= 1200 && !c.text.includes("Ignore me")),
  );
  const pdf = await parsePdf(pdfFixture(), "10.1234/1");
  assert.ok(
    pdf.some(
      (c) =>
        c.text.includes("Sample size 120") &&
        c.page === 2 &&
        c.tag === "[10.1234/1 | Page 2]",
    ),
  );
  assert.equal(blocked.mock.callCount(), 0);
});
test("consent, fixed hosts, attachment keys and loopback confinement", async (t) => {
  process.env.RESEARCH_HUB_ZOTERO = "local";
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string) => {
    requests.push(String(input));
    return new Response(null, {
      status: 302,
      headers: { Location: "https://example.org/never" },
    });
  });
  for (const bad of [
    { source: "pmc", identifier: "PMC1234" },
    { source: "arxiv", identifier: "2401.10000" },
    { source: "zotero", attachment_key: "ABCDEFGH" },
    { source: "zotero", attachment_key: "../other", allow_local_pdf: true },
  ]) {
    await assert.rejects(async () => passages(bad as never));
  }
  assert.deepEqual(requests, []);
  await assert.rejects(async () =>
    passages({
      source: "zotero",
      attachment_key: "ABCDEFGH",
      allow_local_pdf: true,
    }),
  );
  assert.ok(
    requests.length > 0 &&
      requests.every((url) =>
        /^http:\/\/(?:127\.0\.0\.1|localhost):23119\/api\//.test(url),
      ),
  );
});
test("arXiv on explicit request labels abstract fallback; Zotero only resolves a local file URL", async (t) => {
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { pathToFileURL } = await import("node:url");
  const dir = mkdtempSync(join(tmpdir(), "hub-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "synthetic test.pdf");
  writeFileSync(path, pdfFixture());
  const key = "ABCDEFGH",
    base = "http://127.0.0.1:23119/api/users/0/items/" + key;
  const requests: string[] = [];
  let url = pathToFileURL(path).href;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, options: RequestInit) => {
      assert.equal(options.redirect, "error");
      requests.push(String(input));
      switch (String(input)) {
        case "https://arxiv.org/html/2401.10000":
          return new Response("", { status: 404 });
        case "https://arxiv.org/abs/2401.10000":
          return new Response(
            '<blockquote class="abstract">Abstract: Sample size 120</blockquote>',
          );
        case base:
          return Response.json({
            key,
            data: { itemType: "attachment", contentType: "application/pdf" },
          });
        case base + "/file/view/url":
          return new Response(url);
        default:
          throw Error("Unexpected request");
      }
    },
  );
  const abstract = await passages({
    source: "arxiv",
    identifier: "2401.10000",
    online: true,
    limit: 1,
  });
  assert.equal(abstract.passages[0].tag, "[arXiv:2401.10000 | Abstract]");
  assert.equal(abstract.passages[0].text, "Sample size 120");
  process.env.RESEARCH_HUB_ZOTERO = "local";
  const settings = {
    source: "zotero" as const,
    attachment_key: key,
    allow_local_pdf: true as const,
    query: "sample",
  };
  const result = await passages(settings);
  assert.equal(result.passages[0].tag, "[zotero:ABCDEFGH | Page 2]");
  assert.ok(!JSON.stringify(result).includes("hub-fixture-"));
  url = "file://remote-share/test.pdf";
  await assert.rejects(passages(settings));
  assert.deepEqual(requests.slice(2), [
    base,
    base + "/file/view/url",
    base,
    base + "/file/view/url",
  ]);
});
