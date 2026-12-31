// Screenshots of the three views that had visual defects, for a human look:
//   settings-benchwise.png, settings-hub.png (the AI model settings panel, open)
//   hub-link-button.png (a Procedure Link button inside a real reply bubble)
//   plan-card-in-view.png (the plan card after a plan is proposed from the chat)
// Usage: node tools/screenshots-fixes.mjs   Output: docs/screenshots/fix-*.png
import { mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.mjs";
import { launch, openPage, serveSite, SITES } from "../tests/e2e/helpers.mjs";

const out = path.join(ROOT, "docs", "screenshots");
mkdirSync(out, { recursive: true });
const bench = await serveSite(SITES.benchwise, 8138);
const hub = await serveSite(SITES.hub, 8139);
const browser = await launch();
const saved = [];

/**
 * Wait a moment for animations to settle.
 *
 * :param ms: Milliseconds.
 */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Screenshot the assistant section of a page with its settings panel open.
 *
 * :param url: The site address.
 * :param name: The file name.
 */
async function settings(url, name) {
  const { page } = await openPage(browser, `${url}/`, { width: 1280, height: 1000 });
  await page.waitForSelector("#ns-key", { timeout: 20000 });
  await page.evaluate(() => {
    document.querySelectorAll("details").forEach((node) => { node.open = true; });
    document.querySelector("#assistant").scrollIntoView({ behavior: "instant", block: "start" });
  });
  await wait(900);
  await page.screenshot({ path: path.join(out, name) });
  saved.push(name);
  await page.close();
}

try {
  await settings(bench.url, "fix-settings-benchwise.png");
  await settings(hub.url, "fix-settings-hub.png");

  const link = await openPage(browser, `${hub.url}/`, { width: 1280, height: 900 });
  await link.page.waitForSelector("#ns-key", { timeout: 20000 });
  await link.page.evaluate(() => {
    const user = document.createElement("div");
    user.className = "ns-msg user";
    user.textContent = "How do we get EXP-0398 witnessed?";
    const bot = document.createElement("div");
    bot.className = "ns-msg bot";
    const rich = document.createElement("div");
    rich.className = "ns-rich";
    rich.innerHTML = "<p>Benchwise says: open Experiments, open EXP-0398, then the witness signs.</p>";
    const anchor = document.createElement("a");
    anchor.className = "procedure-link";
    anchor.href = "http://127.0.0.1:8080/index.html#handrail=request_witness_signoff&key=EXP-0398";
    anchor.textContent = "Open the guided walkthrough on Benchwise →";
    rich.append(anchor);
    bot.append(rich);
    const box = document.querySelector(".ns-msgs");
    box.append(user, bot);
    bot.scrollIntoView({ behavior: "instant", block: "center" });
  });
  await wait(900);
  await link.page.screenshot({ path: path.join(out, "fix-hub-link-button.png") });
  saved.push("fix-hub-link-button.png");

  const plan = await openPage(browser, `${bench.url}/`, { width: 1280, height: 900 });
  await plan.page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await plan.page.evaluate(() => document.querySelector("#assistant").scrollIntoView({ behavior: "instant" }));
  await plan.page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.proposePlan({ title: "Create Pilot Studies with a Dose check experiment", steps: [{ kind: "create_notebook", title: "Pilot Studies", project: "Oncology" }, { kind: "create_experiment", notebook: "last", title: "Dose check" }] });
  });
  await wait(900);
  await plan.page.screenshot({ path: path.join(out, "fix-plan-card-in-view.png") });
  saved.push("fix-plan-card-in-view.png");

  const tour = await openPage(browser, `${bench.url}/`, { width: 1280, height: 900 });
  await tour.page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await tour.page.click("#take-tour");
  await tour.page.waitForSelector("#tour-bar:not([hidden])", { timeout: 5000 });
  await wait(2500);
  await tour.page.screenshot({ path: path.join(out, "fix-tour-bar.png") });
  saved.push("fix-tour-bar.png");

  const phone = await openPage(browser, `${bench.url}/`, { width: 360, height: 740 });
  await phone.page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await phone.page.click("#take-tour");
  await phone.page.waitForSelector("#tour-bar:not([hidden])", { timeout: 5000 });
  await wait(2500);
  await phone.page.screenshot({ path: path.join(out, "fix-tour-bar-phone.png") });
  saved.push("fix-tour-bar-phone.png");
} finally {
  await browser.close();
  bench.stop();
  hub.stop();
}
console.log(`Saved ${saved.length} screenshots to ${out}:\n${saved.join("\n")}`);
