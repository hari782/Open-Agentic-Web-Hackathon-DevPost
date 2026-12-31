import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press, startAll } from "./helpers.mjs";

// The notebook habit a person actually has: open Notebooks, press New notebook, type, save.
// Typing and saving are not learned (only fixed step names are), so the learned path is the two
// screens, and the page now says "seen 2 of 3" on the way instead of staying silent.
let env;
const contexts = [];
before(async () => {
  env = await startAll([8160, 8161]);
  const shared = env.browser;
  env.browser = {
    newPage: async () => {
      const context = await shared.createBrowserContext();
      contexts.push(context);
      return context.newPage();
    },
  };
});
after(async () => {
  for (const context of contexts) {
    await context.close().catch(() => {});
  }
  await env?.stop();
});

/**
 * Do one round of the habit: Notebooks, New notebook, then type a title and save, which is
 * something that is not a learned step and so ends the run. It waits for the notebook COUNT to
 * go up (the real result of saving), with room for a busy machine, not for a title to appear in
 * the page text.
 *
 * :param page: The puppeteer page.
 * :param name: A notebook title.
 */
async function round(page, name) {
  await press(page, "nav_notebooks");
  const before = await page.$$eval("[data-notebook]", (nodes) => nodes.length);
  await press(page, "btn_new_notebook");
  await page.type('[data-handrail="fld_notebook_title"]', name);
  await page.type('[data-handrail="fld_notebook_project"]', "Habit");
  await press(page, "btn_create_notebook");
  await page.waitForFunction((count) => document.querySelectorAll("[data-notebook]").length > count, { timeout: 15000 }, before);
}

test("worn paths: repeating 'New notebook' says seen 2 of 3, then offers a shortcut that only opens the form", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.worn === "ready", { timeout: 10000 });
  await page.evaluate(() => document.querySelector('[data-handrail="worn_on"]').click());
  await round(page, "Habit one");
  await round(page, "Habit two");
  await press(page, "nav_dashboard");
  await page.waitForFunction(() => /seen 2 of 3/.test(document.body.textContent), { timeout: 15000 });
  assert.equal(await page.$('[data-worn="run"]'), null, "two repeats are not yet an offer");
  await round(page, "Habit three");
  await page.waitForSelector('[data-worn="run"]', { timeout: 15000 });
  const notebooks = await page.$$eval("[data-notebook]", (nodes) => nodes.length);
  await press(page, "nav_dashboard");
  await page.evaluate(() => document.querySelector('[data-worn="run"]').click());
  await page.waitForFunction(() => document.querySelector("form[data-form=new-notebook]") && !document.querySelector("form[data-form=new-notebook]").hidden, { timeout: 15000 });
  assert.equal(await page.$eval('[data-handrail="fld_notebook_title"]', (node) => node.value), "", "nothing is typed for the person");
  assert.equal(await page.$$eval("[data-notebook]", (nodes) => nodes.length), notebooks, "nothing was saved for the person");
  assert.equal(await page.$('[data-worn="run"]'), null, "the offer is gone once it has been used");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.handrail), "fld_notebook_title", "the cursor is in the title field, ready to type");
  await page.close();
});
