import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press, real } from "./helpers.mjs";
import { startLab } from "./lab-env.mjs";

let env;
before(async () => { env = await startLab(8150); });
after(async () => { await env?.stop(); });

/**
 * Open LabTrack and wait until its guide is ready.
 *
 * :param hash: Optional Procedure Link fragment.
 * :return: {page, errors}.
 */
async function open(hash = "") {
  const opened = await openPage(env.browser, `${env.lab.url}/${hash}`);
  await opened.page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  return opened;
}

/**
 * Call a LabPage method the way a site action does.
 *
 * :param page: The puppeteer page.
 * :param method: The method name.
 * :param arg: The argument.
 * :return: The result.
 */
async function call(page, method, arg) {
  return page.evaluate(async (name, value) => (await import("/js/app.js")).App.page[name](value), method, arg);
}

test("labtrack: boots with the guide and no console errors", async () => {
  const { page, errors } = await open();
  assert.deepEqual(real(errors), []);
  assert.equal(await page.$eval("h1", (node) => node.textContent), "Overview");
  await page.close();
});

test("labtrack: a person can create a project by hand, and the activity log says a person did it", async () => {
  const { page } = await open();
  await press(page, "nav_projects");
  await press(page, "btn_new_project");
  await page.type('[data-handrail="fld_project_name"]', "Antibody screen");
  await page.type('[data-handrail="fld_project_owner"]', "Dr. Lee");
  await press(page, "btn_create_project");
  await page.waitForFunction(() => document.querySelectorAll("[data-project]").length === 3, { timeout: 5000 });
  await press(page, "nav_log");
  assert.match(await page.$eval("#screen", (node) => node.textContent), /Antibody screen/);
  assert.equal(await page.$$eval(".chip-agent", (nodes) => nodes.length), 0, "a person's change is not marked as the assistant's");
  await page.close();
});

test("labtrack: a refused form shows the reason beside the field and keeps what was typed", async () => {
  const { page } = await open();
  await press(page, "nav_projects");
  await press(page, "btn_new_project");
  await page.type('[data-handrail="fld_project_name"]', "ab");
  await press(page, "btn_create_project");
  assert.match(await page.$eval("form[data-form=new-project] [data-error]", (node) => node.textContent), /at least 3 characters/);
  assert.equal(await page.$eval('[data-handrail="fld_project_name"]', (node) => node.value), "ab");
  await page.close();
});

test("labtrack: a run moves to its next state and finishing asks for the result", async () => {
  const { page } = await open();
  await press(page, "nav_runs");
  page.once("dialog", (dialog) => dialog.accept("EC50 3.2 uM"));
  await press(page, "btn_advance_run", "R-102");
  await page.waitForFunction(() => document.querySelector('[data-run-row="R-102"] .chip-done'), { timeout: 5000 });
  assert.match(await page.$eval('[data-run-row="R-102"]', (node) => node.textContent), /EC50 3.2 uM/);
  await page.close();
});

test("labtrack: phone width has no sideways scroll", async () => {
  const { page } = await openPage(env.browser, `${env.lab.url}/`, { width: 360, height: 740 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true);
  await page.close();
});
