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
            created: new Date().toISOString(),
          },
        ],
      }),
    );
    await page.click("#load");
    assert.match(await page.innerText("#details"), /3 newly/);
    await page.click("summary");
    await page.fill("#task", "മലയാളം");
    await page.press("#task", "Enter");
    await page.check("li input");
    await page.fill("#note", "സ്കെച്ച്");
    const pad = page.locator("#pad");
    await pad.scrollIntoViewIfNeeded();
    let r = await pad.boundingBox();
    await page.mouse.move(r.x + 30, r.y + 40);
    await page.mouse.down();
    await page.mouse.move(r.x + 170, r.y + 60, { steps: 20 });
    await page.mouse.up();
    assert.equal(await page.locator("polyline").count(), 1);
    const file = page.waitForEvent("download");
    await page.click("#save");
    const saved = await (await file).path();
    await page.click("#undo");
    assert.equal(await page.locator("polyline").count(), 0);
    await page.reload();
    await page.click("summary");
    await page.setInputFiles("#file", saved);
    await page.waitForSelector("polyline");
    assert.equal(await page.inputValue("#note"), "സ്കെച്ച്");
    assert(await page.isChecked("li input"));
    await page.fill("#raw", "{}");
    await page.click("#load");
    assert.match(await page.innerText("#feedback"), /Invalid/);
    assert.equal(await page.locator("polyline").count(), 1);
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
