// Take screenshots of the sites in headless Chrome, for visual review and the Devpost
// submission. Usage: node tools/screenshots.mjs
// Output: docs/screenshots/*.png
import { mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.mjs";
import { launch, openPage, serveSite, SITES } from "../tests/e2e/helpers.mjs";

const out = path.join(ROOT, "docs", "screenshots");
mkdirSync(out, { recursive: true });
const bench = await serveSite(SITES.benchwise, 8094);
const hub = await serveSite(SITES.hub, 8095);
const browser = await launch();

/**
 * Click a control by its data-handrail mark.
 *
 * :param page: The puppeteer page.
 * :param mark: The data-handrail value.
 * :param key: Optional data-handrail-key.
 */
async function press(page, mark, key = null) {
  const selector = key ? `[data-handrail="${mark}"][data-handrail-key="${key}"]` : `[data-handrail="${mark}"]`;
  await page.waitForSelector(selector, { visible: true, timeout: 5000 });
  await page.click(selector);
  await new Promise((resolve) => setTimeout(resolve, 600));
}

const shots = [];
try {
  const desktop = await openPage(browser, `${bench.url}/`, { width: 1440, height: 900 });
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await desktop.page.screenshot({ path: path.join(out, "01-hero.png") });
  shots.push("01-hero.png");
  await desktop.page.evaluate(() => document.querySelector("#app").scrollIntoView());
  await new Promise((resolve) => setTimeout(resolve, 900));
  await desktop.page.screenshot({ path: path.join(out, "02-dashboard.png") });
  shots.push("02-dashboard.png");
  await press(desktop.page, "nav_experiments");
  await press(desktop.page, "btn_open_experiment", "EXP-0412");
  await desktop.page.screenshot({ path: path.join(out, "03-experiment.png") });
  shots.push("03-experiment.png");
  await press(desktop.page, "nav_plates");
  await desktop.page.screenshot({ path: path.join(out, "04-plates.png") });
  shots.push("04-plates.png");
  const mobile = await openPage(browser, `${bench.url}/`, { width: 390, height: 844 });
  await new Promise((resolve) => setTimeout(resolve, 1200));
  await mobile.page.screenshot({ path: path.join(out, "05-mobile.png") });
  shots.push("05-mobile.png");
  const hubShot = await openPage(browser, `${hub.url}/`, { width: 1440, height: 900 });
  await new Promise((resolve) => setTimeout(resolve, 1200));
  await hubShot.page.screenshot({ path: path.join(out, "06-hub.png") });
  shots.push("06-hub.png");
} finally {
  await browser.close();
  bench.stop();
  hub.stop();
}
console.log(`Saved ${shots.length} screenshots to ${out}:\n${shots.join("\n")}`);
