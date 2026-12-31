import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8110, 8111]); });
after(async () => { await env?.stop(); });

/**
 * Wait until the guide and Worn Paths have booted.
 *
 * :param page: The puppeteer page.
 */
async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready" && document.documentElement.dataset.worn === "ready", { timeout: 10000 });
}

test("a11y: the page has one h1, a main landmark, a skip link, a lang and live regions", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  assert.equal(await page.$$eval("h1", (nodes) => nodes.length), 1);
  assert.ok(await page.$("main"));
  assert.ok(await page.$('a.skip[href="#screen"]'));
  assert.equal(await page.$eval("html", (node) => node.lang), "en");
  assert.ok(await page.$('#status[aria-live="polite"]'));
  assert.ok(await page.$('#hr-live[aria-live="assertive"]'));
  await page.close();
});

test("a11y: every button, link, field and select has an accessible name", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  const unnamed = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("button, a[href], input, select, textarea")) {
      if (el.closest("[hidden], #agent-app")) continue;
      const label = (el.getAttribute("aria-label") || el.textContent || el.value || "").trim()
        || (el.labels && el.labels.length ? el.labels[0].textContent.trim() : "")
        || el.getAttribute("title") || "";
      if (!label) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className}`);
    }
    return out;
  });
  assert.deepEqual(unnamed, []);
  await page.close();
});

test("a11y: the role switch and navigation expose their state to assistive technology", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  assert.equal(await page.$eval("#persona-scientist", (node) => node.getAttribute("aria-pressed")), "true");
  assert.equal(await page.$eval("#persona-witness", (node) => node.getAttribute("aria-pressed")), "false");
  assert.equal(await page.$eval('[data-handrail="nav_dashboard"]', (node) => node.getAttribute("aria-current")), "page");
  await page.close();
});

test("a11y: the whole notebook can be driven with the keyboard alone", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.focus('[data-handrail="nav_notebooks"]');
  await page.keyboard.press("Enter");
  assert.equal(await page.$eval("#screen-title", (node) => node.textContent), "Notebooks");
  await page.focus('[data-handrail="btn_new_notebook"]');
  await page.keyboard.press("Enter");
  const focused = await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.activeElement?.getAttribute("data-handrail"))))));
  assert.equal(focused, "fld_notebook_title", "opening a panel moves focus into its first field");
  await page.keyboard.type("Keyboard notebook");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Access");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".card[data-notebook]").length === 4, { timeout: 5000 });
  assert.equal(await page.$$eval(".card[data-notebook]", (nodes) => nodes.length), 4, "Enter in a form submits it");
  await page.close();
});

test("a11y: a refused field is marked invalid and focused, and its reason is announced as an alert", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.evaluate(() => document.querySelector('[data-handrail="nav_notebooks"]').click());
  await page.evaluate(() => document.querySelector('[data-handrail="btn_new_notebook"]').click());
  await page.waitForSelector('[data-handrail="fld_notebook_title"]', { visible: true });
  await page.type('[data-handrail="fld_notebook_title"]', "ab");
  await page.keyboard.press("Enter");
  assert.equal(await page.$eval('[data-handrail="fld_notebook_title"]', (node) => node.getAttribute("aria-invalid")), "true");
  assert.equal(await page.$eval("form[data-form=new-notebook] [data-error]", (node) => node.getAttribute("role")), "alert");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("data-handrail")), "fld_notebook_title");
  await page.close();
});

test("a11y: a guided step is announced in the polite live region, a refusal in the assertive one", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 1 });
  });
  await page.waitForFunction(() => /Step 1 of 5/.test(document.querySelector("#status").textContent), { timeout: 3000 });
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 4 });
  });
  await page.waitForFunction(() => /Refused/.test(document.querySelector("#hr-live").textContent), { timeout: 3000 });
  await page.close();
});

test("a11y: reduced motion switches the decoration off", async () => {
  const page = await env.browser.newPage();
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(`${env.bench.url}/`, { waitUntil: "networkidle0" });
  assert.equal(await page.$eval("#fx-canvas", (node) => getComputedStyle(node).display), "none", "the particle canvas is hidden");
  assert.equal(await page.$eval(".aurora i", (node) => getComputedStyle(node).animationName), "none");
  assert.equal(await page.$eval("h1", (node) => getComputedStyle(node).opacity), "1", "the headline is visible without its entrance animation");
  await page.close();
});
