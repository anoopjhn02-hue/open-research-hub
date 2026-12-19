// Run against standalone files by default. --live checks the public Pages site.
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const live = process.argv.includes("--live");
const base = live
  ? "https://anoopjhn02-hue.github.io/open-research-hub/"
  : pathToFileURL(resolve("docs")).href + "/";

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
    const request = route.request();
    if (
      live &&
      request.isNavigationRequest() &&
      request.method() === "GET" &&
      ["demo.html", "feedback.html"].includes(
        request.url().slice(base.length),
      ) &&
      request.url().startsWith(base)
    )
      return route.continue();
    errors.push(request.url());
    return route.abort();
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("Denied");
        },
      },
    });
  });
  if (live) {
    await page.goto(base + "demo.html");
    await page.locator('#hubLinks a[href="feedback.html"]').press("Enter");
    await page.waitForURL(base + "feedback.html");
  } else {
    await page.context().setOffline(true);
    await page.goto(base + "feedback.html");
  }
  const draft = page.locator("#draft");
  const focus = () => page.evaluate(() => document.activeElement.id);
  const tabTo = async (id) => {
    for (let i = 0; i < 25 && (await focus()) !== id; ++i)
      await page.keyboard.press("Tab");
    assert.equal(await focus(), id);
  };
  const choose = async (id, value) => {
    await tabTo(id);
    for (let i = 0; i < 8; ++i) {
      if ((await page.inputValue("#" + id)) === value) return;
      await page.keyboard.press("ArrowDown");
    }
    assert.fail("Keyboard choice unreachable " + value);
  };
  const empty = async () => {
    for (const id of ["task", "outcome", "barrier", "draft"])
      assert.equal(await page.inputValue("#" + id), "");
    assert(await page.isDisabled("#copy"));
  };
  await empty();
  await choose("task", "compare");
  await choose("outcome", "blocked");
  assert.equal(await draft.inputValue(), "");
  await choose("barrier", "navigation");
  const expected = "ORH61|compare|blocked|navigation";
  assert.equal(await draft.inputValue(), expected);
  assert(await draft.evaluate((el) => el.readOnly));
  await tabTo("copy");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "draft");
  assert.equal(
    await draft.evaluate((el) =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    ),
    expected,
  );
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.equal(page.url(), base + "feedback.html");
  const issue = page.locator("#issue");
  assert.equal(
    await issue.getAttribute("href"),
    "https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=beta.yml",
  );
  assert.equal(await issue.getAttribute("referrerpolicy"), "no-referrer");
  await page.selectOption("#task", "invocation");
  for (const id of ["outcome", "barrier", "draft"])
    assert.equal(await page.inputValue("#" + id), "");
  await page.selectOption("#outcome", "independent");
  await page.selectOption("#barrier", "none");
  assert.equal(await draft.inputValue(), "ORH61|invocation|independent|none");
  await tabTo("clear");
  await page.keyboard.press("Enter");
  await empty();
  assert.equal(await focus(), "task");
  assert.deepEqual(errors, []);
  console.log(live ? "Live" : "Offline", width, "feedback passed");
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
