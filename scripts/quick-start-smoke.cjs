// Run with Playwright and Chrome. Only --live permits page requests.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const live = process.argv.includes("--live");
const base = live
  ? "https://anoopjhn02-hue.github.io/open-research-hub/"
  : pathToFileURL(resolve("docs")).href + "/";
const start = base + "quick-start.html";
const feedback = base + "feedback.html";

async function check(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: 840 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(live ? 30000 : 5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("popup", () => errors.push("Unexpected popup"));
  await page.route(/^https?:/, (route) => {
    const req = route.request();
    if (
      live &&
      req.isNavigationRequest() &&
      req.frame() === page.mainFrame() &&
      req.method() === "GET" &&
      [start, feedback].includes(req.url())
    )
      return route.continue();
    errors.push(req.url());
    return route.abort();
  });
  if (!live) await page.context().setOffline(true);
  await page.addInitScript((supported) => {
    window.calls = [];
    Object.defineProperty(navigator, "share", {
      value: supported
        ? async (data) => {
            window.calls.push(data);
            if (window.calls.length === 1)
              throw new DOMException("Canceled", "AbortError");
          }
        : undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw Error("Unexpected clipboard write");
        },
      },
    });
  }, width === 360);
  const checkPage = async () => {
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
  };
  await page.goto(start + "#student");
  for (const id of ["student", "researcher"]) {
    const section = page.locator("#" + id);
    assert(await section.isVisible());
    await section.locator("details:not([open]) summary").press("Enter");
    for (const name of ["demo", "install", "feedback"]) {
      assert(
        await section
          .locator('a[href="' + name + '.html"]')
          .first()
          .isVisible(),
      );
    }
    const box = section.getByRole("checkbox").first();
    const progress = section.locator("output");
    assert.match(await progress.innerText(), /0 of 3/);
    await box.press("Space");
    assert(await box.isChecked());
    assert.match(await progress.innerText(), /1 of 3/);
  }
  await page
    .locator("#student")
    .getByRole("button", { name: /^Reset/ })
    .press("Enter");
  assert.equal(await page.locator("#student :checked").count(), 0);
  assert.equal(await page.locator("#researcher :checked").count(), 1);
  await checkPage();
  await page.reload();
  assert.equal(await page.locator(":checked").count(), 0);

  await page.goto(feedback);
  const share = page.locator("#share");
  assert.equal(await share.isVisible(), width === 360);
  assert(await page.isDisabled("#download"));
  assert(await share.isDisabled());
  await page.selectOption("#task", "evidence");
  await page.selectOption("#outcome", "assisted");
  assert(await page.isDisabled("#download"));
  await page.selectOption("#barrier", "wording");
  const expected = "ORH61|evidence|assisted|wording";
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.press("#download", "Enter"),
  ]);
  assert.equal(download.suggestedFilename(), "orh-feedback.txt");
  assert.deepEqual(
    await readFile(await download.path()),
    Buffer.from(expected + "\n"),
  );
  await download.delete();
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  if (width === 360) {
    await share.press("Enter");
    assert.match(await page.innerText("#status"), /cancel/i);
    assert.equal(await page.inputValue("#draft"), expected);
    await share.press("Enter");
    assert.deepEqual(await page.evaluate(() => window.calls), [
      { text: expected },
      { text: expected },
    ]);
  }
  await checkPage();
  await page.press("#clear", "Enter");
  assert.equal(await page.inputValue("#draft"), "");
  assert(await page.isDisabled("#download"));
  assert(await share.isDisabled());
  assert.equal(page.url(), feedback);
  await checkPage();
  console.log(
    live ? "Live" : "Offline",
    width,
    "quick starts and private feedback passed",
  );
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
