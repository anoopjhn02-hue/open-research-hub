// Synthetic batches only. Live mode permits just the two page navigations.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const live = process.argv.includes("--live");
const base = live
  ? "https://anoopjhn02-hue.github.io/open-research-hub/"
  : pathToFileURL(resolve("docs")).href + "/";
const join = base + "join.html";
const planner = base + "pilot-planner.html";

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
      [join, planner].includes(req.url().split("#")[0])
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
  await page.addInitScript((reject) => {
    window.writes = [];
    window.printCalls = 0;
    window.print = () => {
      window.printCalls++;
    };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          if (reject) throw new Error("Test denied");
          window.writes.push(text);
        },
      },
    });
  }, width === 360);
  await page.goto(join);
  await clean();
  const press = (id) => page.press("#" + id, "Enter");
  const writes = () => page.evaluate(() => window.writes);
  assert.deepEqual(await writes(), []);
  const reply = page.locator("#reply");
  const message = await reply.inputValue();
  assert(message.trim());
  assert(await reply.evaluate((el) => el.readOnly));
  await press("copy");
  if (width === 360) {
    await page.waitForFunction(() => document.activeElement.id === "reply");
    assert.equal(
      await reply.evaluate((el) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
      message,
    );
    assert.deepEqual(await writes(), []);
  } else {
    await press("copyLink");
    assert.deepEqual(await writes(), [
      message,
      "https://anoopjhn02-hue.github.io/open-research-hub/join.html",
    ]);
  }
  await press("print");
  assert.equal(await page.evaluate(() => window.printCalls), 1);
  await page.emulateMedia({ media: "print" });
  assert(await page.isVisible("svg#qr"));
  assert(await page.isHidden("#print"));
  await page.emulateMedia({ media: "screen" });
  await clean();
  await page.goto(planner);
  const credit = async (n) => {
    await page.waitForFunction(
      (n) => document.querySelector("#credit").textContent.trim() === String(n),
      n,
    );
  };
  await credit(0);
  const groups = {};
  for (const [key, attended] of Object.entries({
    r1s: 3,
    r1r: 3,
    r2s: 4,
    r2r: 2,
  })) {
    groups[key] = { booked: 1, attended };
    await page.fill("#" + key + "-booked", "1");
    await page.fill("#" + key + "-attended", String(attended));
  }
  await credit(11);
  await clean();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    press("download"),
  ]);
  assert.equal(download.suggestedFilename(), "orh-pilot-counts.json");
  const content = await readFile(await download.path(), "utf8");
  await download.delete();
  assert.deepEqual(JSON.parse(content), { version: 1, groups });
  await press("clear");
  await credit(0);
  const restore = (text) =>
    page.setInputFiles("#import", {
      name: "counts.json",
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
  await restore(content);
  await credit(11);
  await page.fill("#r2r-attended", "3");
  await credit(12);
  for (const bad of [
    JSON.stringify({ version: 1, groups, marker: "private-text" }),
    JSON.stringify({ version: 2, groups }),
    content + " ".repeat(4097),
    "ORH61|compare|blocked|setup",
  ]) {
    await restore(bad);
    await page
      .locator("#status")
      .filter({ hasText: /invalid/i })
      .waitFor();
    assert(await page.isDisabled("#download"));
    assert.doesNotMatch(await page.innerText("body"), /private-text/);
    await press("clear");
    await credit(0);
  }
  // Clearing the planner must cancel a still-pending restore.
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = function () {
      File.prototype.text = read;
      return new Promise((resolve) => {
        window.finishRead = async () => resolve(await read.call(this));
      });
    };
  });
  await restore(content);
  await press("clear");
  await page.evaluate(() => window.finishRead());
  await credit(0);
  await restore(content);
  await credit(11);
  await page.reload();
  await credit(0);
  await clean();
  console.log(
    live ? "Live" : "Offline",
    width,
    "invitation and private planner passed",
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
