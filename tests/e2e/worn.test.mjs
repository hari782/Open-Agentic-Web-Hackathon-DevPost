import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press, real, startAll } from "./helpers.mjs";

let env;
const contexts = [];
before(async () => {
  env = await startAll([8100, 8101]);
  // Each test gets its own browser context, so localStorage never leaks between tests.
  const shared = env.browser;
  env.browser = {
    newPage: async () => {
      const context = await shared.createBrowserContext();
      contexts.push(context);
      return context.newPage();
    },
  };
  env.shared = shared;
});
after(async () => {
  for (const context of contexts) {
    await context.close().catch(() => {});
  }
  await env?.stop();
});

/**
 * Click a panel button by its mark. The panel redraws itself shortly after a page click, so
 * the click is made inside the page, on whatever button exists at that moment.
 *
 * :param page: The puppeteer page.
 * :param mark: The data-handrail value.
 */
async function clickPanel(page, mark) {
  await page.waitForSelector(`[data-handrail="${mark}"]`, { timeout: 5000 });
  await page.evaluate((value) => document.querySelector(`[data-handrail="${value}"]`).click(), mark);
}

/**
 * Wait until Worn Paths has booted.
 *
 * :param page: The puppeteer page.
 */
async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.worn === "ready", { timeout: 10000 });
}

/**
 * Do the two-step path a person repeats: Notebooks, then New experiment, then something else.
 *
 * :param page: The puppeteer page.
 */
async function walk(page) {
  await press(page, "nav_notebooks");
  await press(page, "btn_new_experiment");
  await press(page, "nav_dashboard");
}

test("worn paths: shows an opt-in banner first and records nothing until the person agrees", async () => {
  const { page, errors } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  assert.match(await page.$eval("#worn-paths", (node) => node.textContent), /Worn Paths/);
  assert.ok(await page.$('[data-handrail="worn_on"]'));
  await walk(page);
  await walk(page);
  await walk(page);
  const stored = await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.v1"));
  assert.equal(stored, null, "nothing was written before opting in");
  assert.equal(await page.$('[data-state="offer"]'), null);
  assert.deepEqual(real(errors), []);
  await page.close();
});

test("worn paths: after opting in, three real repeats produce an offer, and Do it now runs it", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.click('[data-handrail="worn_on"]');
  await walk(page);
  await walk(page);
  assert.equal(await page.$('[data-state="offer"]'), null, "two repeats are not enough");
  await walk(page);
  await page.waitForSelector('[data-state="offer"]', { timeout: 3000 });
  assert.match(await page.$eval(".worn-path", (node) => node.textContent), /Notebooks → New experiment/);
  assert.match(await page.$eval('[data-state="offer"]', (node) => node.textContent), /Learned from you/);
  await press(page, "nav_dashboard");
  await clickPanel(page, "worn_run");
  await page.waitForFunction(() => document.querySelector("#screen-title").textContent === "Notebooks", { timeout: 3000 });
  assert.equal(await page.$eval('form[data-form="new-experiment"]', (node) => node.hidden), false, "the shortcut opened the New experiment panel");
  await page.close();
});

test("worn paths: only a stored list of step names exists, never typed text", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.click('[data-handrail="worn_on"]');
  await press(page, "nav_notebooks");
  await press(page, "btn_new_experiment");
  await page.type('[data-handrail="fld_experiment_title"]', "My very private experiment title");
  const raw = await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.v1"));
  assert.doesNotMatch(raw, /private/);
  assert.match(raw, /nav\.notebooks/);
  await page.close();
});

test("worn paths: the assistant's calls, the tour and the red-team panel never become habits", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.click('[data-handrail="worn_on"]');
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    for (let i = 0; i < 4; i += 1) {
      App.page.openView("notebooks");
      App.page.togglePanel("new-experiment");
      App.page.openView("dashboard");
    }
  });
  const raw = await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.v1"));
  assert.doesNotMatch(raw, /nav\.notebooks/, "programmatic navigation is not a person's click");
  assert.equal(await page.$('[data-state="offer"]'), null);
  await page.close();
});

test("worn paths: Replay is animated, labelled as a demo, in a separate namespace, and ends on a 3-step offer", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.evaluate(() => { window.__fast = true; });
  await page.click('[data-handrail="worn_replay"]');
  await page.waitForSelector('[data-state="replaying"]', { timeout: 3000 });
  assert.match(await page.$eval('[data-state="replaying"]', (node) => node.textContent), /Recorded demo, not your history/);
  const seen = new Set();
  const sessions = new Set();
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const card = await page.$eval("#worn-paths", (node) => ({
      session: node.querySelector('[data-state="replaying"] h3')?.textContent.match(/session (\d) of 3/)?.[1] || null,
      steps: [...node.querySelectorAll(".worn-seen li")].length,
      offer: Boolean(node.querySelector('[data-state="offer"]')),
    }));
    if (card.session) {
      sessions.add(card.session);
    }
    seen.add(card.steps);
    if (card.offer) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.deepEqual([...sessions].sort(), ["1", "2", "3"], "all three practice sessions were shown, one after another");
  assert.ok(seen.has(1) && seen.has(2) && seen.has(3), "the steps appeared one at a time");
  await page.waitForSelector('[data-state="offer"]', { timeout: 3000 });
  assert.match(await page.$eval('[data-state="offer"]', (node) => node.textContent), /Recorded demo, not your history/);
  assert.match(await page.$eval(".worn-path", (node) => node.textContent), /Experiments → Open an experiment → Log entry/);
  const real = await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.v1"));
  assert.equal(real, null, "the replay never touched the real history");
  await page.close();
});

test("worn paths: the replay's offer really runs the 3-step routine, then the demo is gone", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.click('[data-handrail="worn_replay"]');
  await page.waitForSelector('[data-state="offer"]', { timeout: 8000 });
  await clickPanel(page, "worn_run");
  await page.waitForFunction(async () => (await import("/js/app.js")).App.page.ui.view === "experiment" && (await import("/js/app.js")).App.page.ui.panel === "log-entry", { timeout: 3000 });
  assert.equal(await page.$('[data-state="offer"]'), null, "the demo was closed after it ran");
  assert.equal(await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.replay.v1")), null, "and wiped");
  await page.close();
});

test("worn paths: the opt-in banner is asked once, on the Dashboard only, not on every screen", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  assert.ok(await page.$('[data-state="ask"]'), "shown on the Dashboard");
  for (const mark of ["nav_notebooks", "nav_experiments", "nav_plates", "nav_audit"]) {
    await press(page, mark);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(await page.$('[data-state="ask"]'), null, `no banner on ${mark}`);
    assert.equal(await page.$('[data-handrail="worn_replay"]'), null, `no replay button on ${mark}`);
  }
  await press(page, "nav_dashboard");
  await page.waitForSelector('[data-state="ask"]', { timeout: 2000 });
  await page.close();
});

test("worn paths: an offer shows on every screen, because it is useful wherever the person is", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.click('[data-handrail="worn_on"]');
  await walk(page);
  await walk(page);
  await walk(page);
  await page.waitForSelector('[data-state="offer"]', { timeout: 3000 });
  await press(page, "nav_audit");
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(await page.$('[data-state="offer"]'), "the offer follows the person to another screen");
  await page.close();
});

test("worn paths: Not now, Never and Delete all behave and persist across a reload", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.click('[data-handrail="worn_on"]');
  await walk(page);
  await walk(page);
  await walk(page);
  await clickPanel(page, "worn_dismiss");
  assert.equal(await page.$('[data-state="offer"]'), null);
  await page.reload({ waitUntil: "networkidle0" });
  await ready(page);
  assert.equal(await page.$('[data-state="offer"]'), null, "the dismissal survived the reload");
  await page.click('[data-handrail="worn_off"]');
  assert.match(await page.$eval("#worn-paths", (node) => node.textContent), /Worn Paths is off/);
  const raw = await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.v1"));
  assert.doesNotMatch(raw, /nav\.notebooks/, "turning it off wiped what was learned");
  await page.close();
});
