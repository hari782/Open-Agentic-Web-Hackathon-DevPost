import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { BENCH, startPair } from "./pair.mjs";
import { openPage, press } from "./helpers.mjs";

let pair;
before(async () => { pair = await startPair(); });
after(async () => { await pair?.stop(); });

test("opening a Procedure Link on Benchwise starts the guided walkthrough", async () => {
  const { page } = await openPage(pair.browser, `${BENCH}/index.html#handrail=log_assay_entry&key=EXP-0412`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.waitForSelector("#hr-trail:not([hidden])", { timeout: 5000 });
  assert.match(await page.$eval("#hr-trail", (node) => node.textContent), /Log an assay result with sample metadata/);
  assert.match(await page.$eval("#link-banner", (node) => node.textContent), /Opened a Procedure Link/);
  await page.waitForSelector(".hr-halo", { timeout: 3000 });
  assert.equal(await page.$eval("#screen-title", (node) => node.textContent), "Experiment");
  await page.close();
});

test("a forged Procedure Link is refused on screen and starts nothing", async () => {
  const { page } = await openPage(pair.browser, `${BENCH}/index.html#handrail=export_everything`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.waitForSelector("#link-banner:not([hidden])", { timeout: 5000 });
  assert.match(await page.$eval("#link-banner", (node) => node.textContent), /Procedure Link refused/);
  assert.equal(await page.$(".hr-halo"), null);
  await page.close();
});

test("a link carrying a selector is refused", async () => {
  const { page } = await openPage(pair.browser, `${BENCH}/index.html#handrail=create_experiment&selector=button.danger`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.waitForSelector("#link-banner:not([hidden])", { timeout: 5000 });
  assert.match(await page.$eval("#link-banner", (node) => node.textContent), /refused/);
  await page.close();
});

test("opening a link never signs or changes anything, even for the sign-off procedure", async () => {
  const { page } = await openPage(pair.browser, `${BENCH}/index.html#handrail=request_witness_signoff&key=EXP-0398`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.waitForSelector("#hr-trail:not([hidden])", { timeout: 5000 });
  await press(page, "nav_audit");
  const lines = await page.$$eval("[data-handrail='audit_list'] li", (nodes) => nodes.map((node) => node.textContent));
  assert.ok(lines.every((text) => !/signed by the witness/.test(text)), "no sign-off was recorded");
  await page.close();
});
