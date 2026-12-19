// Run from the checkout with Playwright and Chrome. Only --live makes requests.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const live = process.argv.includes("--live");
const base = "https://anoopjhn02-hue.github.io/open-research-hub/";

async function explorer(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: 840 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(live ? 30000 : 5000);
  const errors = [];
  const topics = new Set();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (!response.ok()) errors.push(response.url());
    if (response.url().endsWith("/latest.json")) topics.add(response.url());
  });
  await page.route(/^https?:/, (route) => {
    const url = route.request().url();
    const file = url.slice(base.length) || "index.html";
    if (
      !url.startsWith(base) ||
      !/^((index|demo|install)\.html|topics\/[a-z-]+\/latest\.json)$/.test(file)
    ) {
      errors.push(url);
      return route.abort();
    }
    return live
      ? route.continue()
      : route.fulfill({ path: resolve("docs", file) });
  });
  const fits = async () => {
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  };
  const ready = async () => {
    await page
      .locator("#stats")
      .filter({ hasText: /6 subjects/ })
      .waitFor();
    assert.equal(topics.size, 6);
    await fits();
  };
  await page.goto(base);
  await ready();
  const title = await page.locator("#list h3").first().innerText();
  await page.fill("#q", title.split(/\s+/)[0]);
  assert.equal(await page.innerText("#heading"), "Search results");
  assert((await page.locator("#list h3").allInnerTexts()).includes(title));
  await page.fill("#q", "");
  await page.locator("#list .mark").first().press("Enter");
  const compare = page.getByRole("button", { name: "Compare", exact: true });
  for (let i = 0; i < 2; i++) await compare.first().press("Enter");
  await page.press("#compareNow", "Enter");
  assert.equal(await page.innerText("#panelTitle"), "Compare papers");
  assert.equal(
    await page.locator("#panel tr").first().locator("td").count(),
    2,
  );
  await fits();
  await page.getByRole("button", { name: "Add all to review" }).press("Enter");
  await page.getByLabel("Research question").fill("Synthetic beta check");
  await page.reload();
  await ready();
  await page.press("#saved", "Enter");
  assert.deepEqual(await page.locator("#list h3").allInnerTexts(), [title]);
  await page.press("#review", "Enter");
  assert.equal(
    await page.getByLabel("Research question").inputValue(),
    "Synthetic beta check",
  );
  async function exported(button, name) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button.press("Enter"),
    ]);
    assert.equal(file.suggestedFilename(), name);
    return readFile(await file.path(), "utf8");
  }
  const review = await exported(
    page.getByRole("button", { name: "Export Markdown" }),
    "literature-review.md",
  );
  assert.match(review, /Synthetic beta check/);
  await page.keyboard.press("Escape");
  await page.locator("#panel").waitFor({ state: "hidden" });
  const ris = await exported(page.locator("#export"), "research.ris");
  assert.equal(ris.match(/^TY  - /gm)?.length, 1);
  assert(ris.includes("TI  - " + title));
  for (const file of ["demo.html", "install.html", "index.html"]) {
    await page.locator('#hubLinks a[href="' + file + '"]').press("Enter");
    await page.waitForURL(base + file);
    await fits();
  }
  await ready();
  assert.deepEqual(errors, []);
  console.log(live ? "Live" : "Offline", width, await page.innerText("#stats"));
  await page.close();
}

async function motion(browser) {
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  for (const file of ["research-hub.svg", "workflow.svg"]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      await page.emulateMedia({ reducedMotion });
      await page.goto(pathToFileURL(resolve("assets", file)).href);
      const ends = await page.evaluate(() =>
        document
          .getAnimations()
          .map((a) => a.effect.getComputedTiming().endTime),
      );
      if (reducedMotion === "reduce") assert.deepEqual(ends, []);
      else assert(ends.length > 0 && ends.every((end) => end <= 5000), file);
    }
  }
  await page.close();
  console.log("Both SVGs passed motion checks");
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [360, 1280]) await explorer(browser, width);
    await motion(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
