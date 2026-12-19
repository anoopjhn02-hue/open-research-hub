// Decode links only. Neither the native handlers nor a real clipboard are used.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const shared = require("../clients/mcp.json");
const vscode = require("../clients/vscode.json");
const codex = readFileSync(resolve(__dirname, "../clients/codex.toml"), "utf8");
const name = "open-research-hub";
const server = shared.mcpServers[name];
const launch = [server.command, ...server.args].join(" ");
const live = process.argv.includes("--live");
const url =
  (live
    ? "https://anoopjhn02-hue.github.io/open-research-hub/install.html"
    : pathToFileURL(resolve(__dirname, "../docs/install.html")).href) +
  "?name=test&command=ignored&config=test#args=ignored";

async function check(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: 840 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(live ? 30000 : 4500);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("popup", () => errors.push("Unexpected popup"));
  await page.route(/^https?:/, (route) => {
    const req = route.request();
    if (
      live &&
      req.isNavigationRequest() &&
      req.method() === "GET" &&
      req.url() === url.split("#")[0]
    )
      return route.continue();
    errors.push(req.url());
    return route.abort();
  });
  if (!live) await page.context().setOffline(true);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          if (window.denyCopy) throw new Error("Denied");
          window.copied = text;
        },
      },
    });
  });
  await page.goto(url);
  const tabTo = async (id) => {
    for (let i = 0; i < 35; i++) {
      if ((await page.evaluate(() => document.activeElement.id)) === id) return;
      await page.keyboard.press("Tab");
    }
    assert.fail("Unreachable by keyboard " + id);
  };
  const fits = async () =>
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Horizontal overflow",
    );
  assert.equal(await page.innerText("#command"), launch);
  await page.locator("#diagnostics summary").press("Enter");
  assert.equal(await page.innerText("#doctor"), launch + " --doctor");
  await tabTo("copyDoctor");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (expected) => window.copied === expected,
    launch + " --doctor",
  );
  await page.evaluate(() => {
    window.denyCopy = true;
  });
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (expected) => String(getSelection()) === expected,
    launch + " --doctor",
  );
  for (const id of ["cursor", "vscode"]) await tabTo(id);
  const cursor = new URL(await page.getAttribute("#cursor", "href"));
  assert.equal(cursor.protocol, "cursor:");
  assert.equal(cursor.host, "anysphere.cursor-deeplink");
  assert.equal(cursor.pathname, "/mcp/install");
  assert.deepEqual([...cursor.searchParams.keys()].sort(), ["config", "name"]);
  assert.equal(cursor.searchParams.get("name"), name);
  const data = cursor.searchParams.get("config");
  const decoded = Buffer.from(data, "base64");
  assert.equal(decoded.toString("base64"), data);
  assert.deepEqual(JSON.parse(decoded.toString()), server);
  const vs = await page.getAttribute("#vscode", "href");
  const prefix = "vscode:mcp/install?";
  assert(vs.startsWith(prefix));
  assert.deepEqual(JSON.parse(decodeURIComponent(vs.slice(prefix.length))), {
    name,
    ...server,
  });
  await tabTo("host");
  for (const [key, expected] of Object.entries({
    shared,
    vscode,
    codex,
    "codex-cli": "codex mcp add " + name + " -- " + launch,
    "claude-cli": "claude mcp add --transport stdio " + name + " -- " + launch,
  })) {
    await page.selectOption("#host", key);
    const text = await page.innerText("#config");
    if (typeof expected === "object")
      assert.deepEqual(JSON.parse(text), expected);
    else if (key === "codex") {
      const normalize = (value) =>
        value
          .trim()
          .replace(/\r\n/g, "\n")
          .replace(/",\s*"/g, '","');
      assert.equal(normalize(text), normalize(expected));
    } else assert.equal(text, expected);
    await fits();
  }
  await tabTo("copy");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () =>
      String(getSelection()) === document.querySelector("#config").textContent,
  );
  assert.equal(page.url(), url);
  assert.deepEqual(
    await page.evaluate(() => [localStorage.length, sessionStorage.length]),
    [0, 0],
  );
  assert.deepEqual(errors, []);
  console.log(
    live ? "Live" : "Offline",
    width,
    "install handoffs, commands and fallback passed",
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
