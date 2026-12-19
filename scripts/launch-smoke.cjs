// Run from the checkout with Playwright and Chrome. Never open a custom URI.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { claims, passages } = require("../examples/timed-talk.json");
const { servers } = require("../clients/vscode.json");

async function activate(page, selector) {
  const control = page.locator(selector);
  for (let i = 0; i < 40; i++) {
    if (await control.evaluate((el) => document.activeElement === el)) {
      await page.keyboard.press("Enter");
      return;
    }
    await page.keyboard.press("Tab");
  }
  assert.fail("Unreachable by keyboard " + selector);
}

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 840 } });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("popup", () => errors.push("Unexpected popup"));
  await page.route(/^https?:/, async (route) => {
    errors.push(route.request().url());
    await route.abort();
  });
  async function open(file) {
    const url = pathToFileURL(resolve("docs", file)).href;
    await page.goto(url);
    assert.equal(page.url(), url);
    await fits();
  }
  async function fits() {
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Horizontal overflow at " + width,
    );
  }
  async function text(selector) {
    return (await page.innerText(selector)).replace(/\s+/g, " ").trim();
  }
  async function progress(n) {
    assert.equal(await text("#progress"), n + " of 3 reviewed");
  }

  await open("demo.html");
  await progress(0);
  const answers = ["supported", "contradicted", "insufficient"];
  for (const [i, claim] of claims.entries()) {
    assert((await text("#claim")).includes(claim.text));
    if (passages[i])
      assert((await text("#passage")).includes(passages[i].text));
    if (i === 0) {
      await activate(page, "[data-answer=contradicted]");
      const incorrect = await text("#feedback");
      assert.match(incorrect, /Review this choice/i);
      await activate(page, "#retry");
      await progress(0);
      assert.notEqual(await text("#feedback"), incorrect);
    }
    await activate(page, "[data-answer=" + answers[i] + "]");
    await progress(i + 1);
    assert.match(await text("#feedback"), /^Correct\b/i);
    await fits();
    if (i < claims.length - 1) await activate(page, "#next");
  }
  await activate(page, "#reset");
  await progress(0);

  await open("install.html");
  const href = await page.getAttribute("#vscode", "href");
  const prefix = "vscode:mcp/install?";
  assert(href.startsWith(prefix));
  const name = "open-research-hub";
  const { command, args } = servers[name];
  assert.deepEqual(JSON.parse(decodeURIComponent(href.slice(prefix.length))), {
    name,
    command,
    args,
  });
  assert.deepEqual(errors, []);
  await page.close();
  console.log("Offline demo and decoded install prompt passed at", width);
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
