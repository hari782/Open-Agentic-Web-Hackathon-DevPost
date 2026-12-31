// Screenshots of the key product moments, for visual review and the Devpost submission.
// Usage: node tools/screenshots-flow.mjs   Output: docs/screenshots/flow-*.png
import { mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.mjs";
import { launch, openPage, serveSite, SITES } from "../tests/e2e/helpers.mjs";

const out = path.join(ROOT, "docs", "screenshots");
mkdirSync(out, { recursive: true });
const bench = await serveSite(SITES.benchwise, 8102);
const browser = await launch();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Click a control by its data-handrail mark, from inside the page.
 *
 * :param page: The puppeteer page.
 * :param mark: The data-handrail value.
 * :param key: Optional data-handrail-key.
 */
async function press(page, mark, key = null) {
  const selector = key ? `[data-handrail="${mark}"][data-handrail-key="${key}"]` : `[data-handrail="${mark}"]`;
  await page.waitForSelector(selector, { timeout: 5000 });
  await page.evaluate((value) => document.querySelector(value).click(), selector);
  await wait(500);
}

/**
 * Scroll the app shell to the top of the viewport.
 *
 * :param page: The puppeteer page.
 */
async function toApp(page) {
  await page.evaluate(() => document.querySelector("#app").scrollIntoView({ behavior: "instant" }));
  await wait(700);
}

const saved = [];
try {
  const { page } = await openPage(browser, `${bench.url}/`, { width: 1440, height: 900 });
  await page.waitForFunction(() => document.documentElement.dataset.worn === "ready");
  await toApp(page);
  await page.evaluate(() => window.__ = 1);
  await press(page, "worn_replay");
  await toApp(page);
  await page.screenshot({ path: path.join(out, "flow-1-worn-paths.png") });
  saved.push("flow-1-worn-paths.png");

  await press(page, "worn_never");
  await press(page, "nav_experiments");
  await press(page, "btn_open_experiment", "EXP-0412");
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "log_assay_entry", step: 3 });
  });
  await wait(900);
  await page.screenshot({ path: path.join(out, "flow-2-guide-halo.png") });
  saved.push("flow-2-guide-halo.png");

  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.guide.stop();
    App.page.setPersona("witness");
    App.page.openView("experiment", "EXP-0398");
  });
  await toApp(page);
  await page.screenshot({ path: path.join(out, "flow-3-witness.png") });
  saved.push("flow-3-witness.png");

  await press(page, "btn_sign_off");
  await page.waitForSelector("dialog.hr-sign[open]");
  await wait(500);
  await page.screenshot({ path: path.join(out, "flow-4-sign-dialog.png") });
  saved.push("flow-4-sign-dialog.png");
  await page.keyboard.press("Escape");

  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.setPersona("scientist");
    App.page.openView("dashboard");
    App.page.proposePlan({ title: "Create Drug Discovery with a Compound Analysis experiment", steps: [{ kind: "create_notebook", title: "Drug Discovery", project: "Pharma" }, { kind: "create_experiment", notebook: "last", title: "Compound Analysis" }] });
  });
  await toApp(page);
  await page.screenshot({ path: path.join(out, "flow-5-plan-card.png") });
  saved.push("flow-5-plan-card.png");

  await page.evaluate(() => document.querySelector("#red-team").scrollIntoView({ behavior: "instant" }));
  await page.evaluate(() => document.querySelectorAll("#red-team .rt-item button").forEach((button) => button.click()));
  await wait(500);
  await page.screenshot({ path: path.join(out, "flow-6-red-team.png") });
  saved.push("flow-6-red-team.png");
} finally {
  await browser.close();
  bench.stop();
}
console.log(`Saved ${saved.length} screenshots:\n${saved.join("\n")}`);
