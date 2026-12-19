// Synthetic batches only. Live mode permits just the three page navigations.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const live = process.argv.includes("--live");
const base = live
  ? "https://anoopjhn02-hue.github.io/open-research-hub/"
  : pathToFileURL(resolve("docs")).href + "/";
const dashboard = base + "beta-dashboard.html";
const pilot = base + "beta.html";
const feedback = base + "feedback.html";

async function check(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: 840 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(live ? 30000 : 6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("popup", () => errors.push("Unexpected popup"));
  await page.route(/^https?:/, (route) => {
    const req = route.request();
    if (
      live &&
      req.isNavigationRequest() &&
      req.frame() === page.mainFrame() &&
      req.method() === "GET" &&
      [pilot, dashboard, feedback].includes(req.url().split("#")[0])
    )
      return route.continue();
    errors.push(req.url());
    return route.abort();
  });
  if (!live) await page.context().setOffline(true);
  async function clean() {
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(
      await page.evaluate(() => [localStorage.length, sessionStorage.length]),
      [0, 0],
    );
    assert.deepEqual(errors, []);
  }
  await page.goto(pilot);
  await clean();
  for (const task of ["compare", "evidence", "discovery", "invocation"]) {
    const link = page.locator('a[href="feedback.html#' + task + '"]').first();
    assert.equal(await link.count(), 1);
  }
  for (const hash of [
    "compare",
    "evidence",
    "discovery",
    "invocation",
    "compare&outcome=blocked",
    "constructor",
  ]) {
    await page.goto(feedback + "#" + hash);
    await page.reload();
    assert.equal(
      await page.inputValue("#task"),
      ["compare", "evidence", "discovery", "invocation"].includes(hash)
        ? hash
        : "",
    );
    for (const field of ["outcome", "barrier", "draft"])
      assert.equal(await page.inputValue("#" + field), "");
  }
  await page.goto(dashboard);
  const press = (id) => page.press("#" + id, "Enter");
  const disabled = async () => {
    assert(await page.isHidden("#results"));
    assert(await page.isDisabled("#download"));
  };
  const invalid = async () => {
    await press("analyze");
    await page
      .locator("#status")
      .filter({ hasText: /invalid/i })
      .waitFor();
    await disabled();
    assert.doesNotMatch(await page.innerText("#status"), /marker/);
  };
  await disabled();
  await press("sample");
  assert(await page.isVisible("#results"));
  assert(await page.isDisabled("#download"));
  await clean();
  const skipped = "ORH61|compare|skipped|setup";
  const blocked = "ORH61|evidence|blocked|wording";
  await page.fill("#lines", skipped);
  await disabled();
  await press("analyze");
  await page.locator("#results").waitFor();
  assert.match(await page.innerText("#results"), /unmeasured/i);
  await page.fill("#lines", blocked + "\nmarker");
  await disabled();
  await invalid();
  const file = (name, data) => ({
    name: name + ".txt",
    mimeType: "text/plain",
    buffer: Buffer.from(data),
  });
  await page.setInputFiles("#files", [
    file("a", blocked),
    file("b", "\uFEFF" + skipped),
  ]);
  assert.equal(await page.inputValue("#lines"), "");
  await invalid();
  await page.setInputFiles("#files", [
    file("a", blocked),
    file("b", skipped + "\r\n"),
  ]);
  await press("analyze");
  await page.locator("#results").waitFor();
  await clean();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    press("download"),
  ]);
  assert.equal(download.suggestedFilename(), "orh-feedback-summary.json");
  const json = JSON.parse(await readFile(await download.path(), "utf8"));
  await download.delete();
  assert.deepEqual(Object.keys(json).sort(), ["reports", "tasks"]);
  assert.equal(json.reports, 2);
  assert.equal(json.tasks.compare.attempts, 0);
  assert.equal(json.tasks.compare.barriers.setup, 1);
  assert.equal(json.tasks.evidence.outcomes.blocked, 1);
  assert.equal(json.tasks.evidence.attempts, 1);
  await press("clear");
  await disabled();
  assert.equal(await page.inputValue("#files"), "");
  assert.equal(await page.inputValue("#lines"), "");
  // A delayed file read must never restore results after Clear.
  await page.setInputFiles("#files", file("pending", blocked));
  await page.evaluate(async () => {
    const file = document.querySelector("#files").files[0];
    const bytes = await file.arrayBuffer();
    file.arrayBuffer = () =>
      new Promise((resolve) => {
        window.resumeRead = () => resolve(bytes);
      });
  });
  await press("analyze");
  await press("clear");
  await page.evaluate(() => window.resumeRead());
  await disabled();
  await clean();
  console.log(live ? "Live" : "Offline", width, "pilot workflow passed");
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [360, 1280]) await check(browser, width);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
