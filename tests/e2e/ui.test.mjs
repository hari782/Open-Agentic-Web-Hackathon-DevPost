import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press, real, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8090, 8091]); });
after(async () => { await env?.stop(); });

test("benchwise: dashboard renders tiles, hero and nav with no errors", async () => {
  const { page, errors } = await openPage(env.browser, `${env.bench.url}/`);
  assert.equal(await page.$$eval(".tile", (nodes) => nodes.length), 4);
  assert.match(await page.$eval("#demo-note", (node) => node.textContent), /synthetic/i);
  assert.match(await page.$eval("h1", (node) => node.textContent), /teaches itself/i);
  assert.equal(await page.$$eval("#nav .nav-item", (nodes) => nodes.length), 5);
  assert.deepEqual(real(errors), []);
  await page.close();
});

test("benchwise: every nav screen opens and the active one is marked", async () => {
  const { page, errors } = await openPage(env.browser, `${env.bench.url}/`);
  const screens = [["nav_notebooks", "Notebooks"], ["nav_experiments", "Experiments"], ["nav_plates", "Plates"], ["nav_audit", "Audit trail"], ["nav_dashboard", "Dashboard"]];
  for (const [mark, title] of screens) {
    await press(page, mark);
    assert.equal(await page.$eval("#screen-title", (node) => node.textContent), title);
    assert.equal(await page.$eval(`[data-handrail="${mark}"]`, (node) => node.getAttribute("aria-current")), "page");
  }
  assert.deepEqual(real(errors), []);
  await page.close();
});

test("benchwise: create a notebook, then an experiment, by hand", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await press(page, "nav_notebooks");
  await press(page, "btn_new_notebook");
  await page.type('[data-handrail="fld_notebook_title"]', "Drug Discovery");
  await page.type('[data-handrail="fld_notebook_project"]', "Pharma");
  await press(page, "btn_create_notebook");
  // The page redraws the list after the click: wait for the fourth card, never count at once.
  await page.waitForFunction(() => document.querySelectorAll(".card[data-notebook]").length === 4, { timeout: 5000 });
  assert.equal(await page.$$eval(".card[data-notebook]", (nodes) => nodes.length), 4);
  await press(page, "btn_new_experiment");
  await page.type('[data-handrail="fld_experiment_title"]', "Compound Analysis");
  await press(page, "btn_create_experiment");
  assert.match(await page.$eval(".exp-head h2", (node) => node.textContent), /Compound Analysis/);
  await page.close();
});

test("benchwise: a refused form shows the reason beside the field and keeps what was typed", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await press(page, "nav_notebooks");
  await press(page, "btn_new_notebook");
  await page.type('[data-handrail="fld_notebook_title"]', "ab");
  await press(page, "btn_create_notebook");
  assert.match(await page.$eval("form[data-form=new-notebook] [data-error]", (node) => node.textContent), /3 to 60/);
  assert.equal(await page.$eval('[data-handrail="fld_notebook_title"]', (node) => node.getAttribute("aria-invalid")), "true");
  assert.equal(await page.$eval('[data-handrail="fld_notebook_title"]', (node) => node.value), "ab");
  await page.close();
});

test("benchwise: log an entry and attach plate metadata", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await press(page, "nav_experiments");
  await press(page, "btn_open_experiment", "EXP-0412");
  await press(page, "btn_log_entry");
  await page.select('[data-handrail="fld_entry_plate"]', "3");
  await page.type('[data-handrail="fld_entry_readout"]', "401.2");
  await press(page, "btn_save_entry");
  await page.waitForFunction(() => document.querySelectorAll(".entry").length === 3, { timeout: 5000 });
  assert.equal(await page.$$eval(".entry", (nodes) => nodes.length), 3);
  await press(page, "btn_add_metadata");
  await page.select('[data-handrail="fld_metadata_entry"]', "E-3");
  await press(page, "btn_attach_metadata");
  assert.match(await page.$eval(".entry:last-child .meta-grid", (node) => node.textContent), /BW-PL-0003/);
  await page.close();
});
