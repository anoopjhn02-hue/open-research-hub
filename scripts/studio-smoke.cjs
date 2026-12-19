const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  url = require("node:url");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await b.newPage({ viewport: { width: 1240, height: 840 } });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.url().startsWith("http")) errors.push(r.url());
    });
    await page.goto(url.pathToFileURL(path.resolve("review-studio.html")).href);

    await page.click("#bars button:nth-child(3)");
    assert.match(await page.innerText("#details"), /Incomplete/);
    await page.click("summary");
    await page.fill(
      "#raw",
      JSON.stringify({
        results: [
          {
            version: 5,
            added: 3,
            changed: 1,
            no_longer_seen: 0,
            partial: false,
            included: 30,
            coverage_warning: "Narrow this query or split by topic.",
            created: new Date().toISOString(),
          },
        ],
      }),
    );
    await page.click("#load");
    assert.match(await page.innerText("#details"), /3 newly/);
    assert.match(await page.innerText("#details"), /Narrow this query/);
    await page.fill(
      "#raw",
      JSON.stringify({
        review_name: "Studio",
        version: 1,
        revision: "12345678-1234-4234-8234-123456789012",
        evidence: [{ id: "doi:10.1234/1", title: "Methods <img src=x>" }],
      }),
    );
    await page.press("#load", "Enter");
    await page.click("summary");
    await page.fill("#task", "Review conclusions");
    await page.press("#task", "Enter");
    await page.check("li input");
    await page.fill("#note", "Check citations");
    assert.equal(await page.locator("#pad,polyline,#matrix img").count(), 0);
    await page.fill("#columnName", "QA metric");
    await page.press("#addColumn", "Enter");
    assert.match(await page.innerText("#matrix"), /QA metric/);
    await page.fill("#cellValue0", "12");
    await page.fill("#cellCitation0", "[10.1234/1 | Page 2]");
    const matrixFile = page.waitForEvent("download");
    await page.press("#downloadMatrix", "Enter");
    const payload = JSON.parse(
      require("node:fs").readFileSync(await (await matrixFile).path(), "utf8"),
    );
    assert.equal(payload.rows[0].record_id, "doi:10.1234/1");
    assert.deepEqual(payload.rows[0].cells, [
      { column: "QA metric", value: "12", citation: "[10.1234/1 | Page 2]" },
    ]);
    const file = page.waitForEvent("download");
    await page.click("#save");
    const saved = await (await file).path();
    await page.reload();
    await page.click("summary");
    await page.setInputFiles("#file", saved);
    await page.getByText("QA metric", { exact: false }).first().waitFor();
    assert.equal(await page.inputValue("#note"), "Check citations");
    assert(await page.isChecked("li input"));
    await page.fill("#raw", "{}");
    await page.click("#load");
    assert.match(await page.innerText("#feedback"), /Invalid/);
    assert.match(await page.innerText("#matrix"), /QA metric/);
    await page.setViewportSize({ width: 375, height: 800 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log("Studio offline smoke passed");
  } finally {
    await b.close();
  }
})();
