import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, real, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8120, 8121]); });
after(async () => { await env?.stop(); });

/**
 * Open Benchwise in its own browser context, so no localStorage leaks between tests.
 *
 * :param hash: An optional Procedure Link fragment.
 * :return: {page, errors, close}.
 */
async function open(hash = "") {
  const context = await env.browser.createBrowserContext();
  const opened = await openPage(context, `${env.bench.url}/${hash}`);
  await opened.page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  return { ...opened, close: () => context.close() };
}

/**
 * Wait until the guide is on a step, then check it and where its halo is.
 *
 * :param page: The puppeteer page.
 * :param step: The expected step number.
 * :param target: The expected control mark.
 */
async function expectStep(page, step, target) {
  await page.waitForFunction((number) => document.querySelector("#hr-trail li.now")?.dataset.step === String(number), { timeout: 4000 }, step);
  // The halo glides to its control (a 0.25 s transition) while the page may still scroll
  // smoothly, so it must be seen sitting on the control for half a second in a row.
  const sits = () => page.evaluate((mark) => {
    const ring = document.querySelector(".hr-halo");
    const node = document.querySelector(`[data-handrail="${mark}"]`);
    if (!ring || !node) {
      return null;
    }
    const a = ring.getBoundingClientRect();
    const b = node.getBoundingClientRect();
    return { ok: Math.abs(b.left - 8 - a.left) < 3 && Math.abs(b.top - 8 - a.top) < 3 && b.width > 0, ring: [a.left, a.top].map(Math.round), node: [b.left, b.top].map(Math.round) };
  }, target);
  let still = 0;
  let last = null;
  for (let attempt = 0; attempt < 60 && still < 5; attempt += 1) {
    last = await sits();
    still = last && last.ok ? still + 1 : 0;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(still >= 5, `halo sits on ${target} at step ${step} (last seen ${JSON.stringify(last)})`);
  assert.equal(await page.$eval("#hr-trail li.now", (node) => Number(node.dataset.step)), step, `trail is still on step ${step}`);
}

/**
 * A real mouse click on a control, as a person would do it.
 *
 * :param page: The puppeteer page.
 * :param selector: The control.
 */
async function click(page, selector) {
  await page.waitForSelector(selector, { visible: true, timeout: 5000 });
  await page.evaluate((css) => document.querySelector(css).scrollIntoView({ block: "center", behavior: "instant" }), selector);
  await page.click(selector);
}

/**
 * Pick the next option of a select with the keyboard (a real, trusted change event).
 *
 * :param page: The puppeteer page.
 * :param selector: The select.
 */
async function pickNext(page, selector) {
  await page.focus(selector);
  await page.keyboard.press("ArrowDown");
}

test("Procedure Link: a real person can walk all 10 steps of 'log an assay result', the halo moving every time", async () => {
  const { page, errors, close } = await open("#handrail=log_assay_entry&key=EXP-0412");
  await page.waitForSelector("#hr-trail:not([hidden])");
  await expectStep(page, 1, "nav_experiments");
  await click(page, '[data-handrail="nav_experiments"]');
  await expectStep(page, 2, "btn_open_experiment");
  await click(page, '[data-handrail="btn_open_experiment"][data-handrail-key="EXP-0412"]');
  await expectStep(page, 3, "btn_log_entry");
  await click(page, '[data-handrail="btn_log_entry"]');
  await expectStep(page, 4, "fld_entry_plate");
  await pickNext(page, '[data-handrail="fld_entry_plate"]');
  await expectStep(page, 5, "fld_entry_readout");
  await page.type('[data-handrail="fld_entry_readout"]', "37.5");
  await expectStep(page, 6, "btn_save_entry");
  await click(page, '[data-handrail="btn_save_entry"]');
  await expectStep(page, 7, "btn_add_metadata");
  await click(page, '[data-handrail="btn_add_metadata"]');
  await expectStep(page, 8, "fld_metadata_entry");
  // "Choose the entry you just saved": the newest entry is the last option. End is a real
  // keyboard press, so the browser sends a trusted change event.
  await page.focus('[data-handrail="fld_metadata_entry"]');
  await page.keyboard.press("End");
  await expectStep(page, 9, "fld_metadata_sample");
  await pickNext(page, '[data-handrail="fld_metadata_sample"]');
  await expectStep(page, 10, "btn_attach_metadata");
  await click(page, '[data-handrail="btn_attach_metadata"]');
  await page.waitForFunction(() => /last step/.test(document.querySelector("#hr-trail")?.textContent || ""), { timeout: 4000 });
  assert.equal(await page.$(".hr-halo"), null, "no halo after the last step");
  const saved = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    const experiment = App.page.getState().experiments.find((one) => one.id === "EXP-0412");
    const mine = experiment.entries.find((entry) => entry.readout === 37.5);
    return { id: mine?.id, metadata: mine?.metadata !== null && mine?.metadata !== undefined, via: App.page.audit().at(-1).via };
  });
  assert.equal(saved.id, "E-3", "the entry the person typed was really saved");
  assert.equal(saved.metadata, true, "the sample metadata was attached to THAT entry");
  assert.equal(saved.via, "person", "the person did it, not the assistant");
  await page.close();
  await close();
  assert.deepEqual(real(errors), []);
});

test("assistant show_step: a real person can walk all 5 steps of 'create an experiment' and the experiment really exists", async () => {
  const { page, errors, close } = await open();
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 1 });
  });
  await expectStep(page, 1, "nav_notebooks");
  await click(page, '[data-handrail="nav_notebooks"]');
  await expectStep(page, 2, "btn_new_experiment");
  await click(page, '[data-handrail="btn_new_experiment"]');
  await expectStep(page, 3, "fld_experiment_notebook");
  await pickNext(page, '[data-handrail="fld_experiment_notebook"]');
  await expectStep(page, 4, "fld_experiment_title");
  await page.type('[data-handrail="fld_experiment_title"]', "Edge effect check");
  await expectStep(page, 5, "btn_create_experiment");
  await click(page, '[data-handrail="btn_create_experiment"]');
  await page.waitForFunction(() => /last step/.test(document.querySelector("#hr-trail")?.textContent || ""), { timeout: 4000 });
  const made = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    return App.page.getState().experiments.some((one) => one.title === "Edge effect check");
  });
  assert.equal(made, true);
  await page.close();
  await close();
  assert.deepEqual(real(errors), []);
});

test("a script's click on the highlighted control does NOT advance the guide", async () => {
  const { page, close } = await open();
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 1 });
    document.querySelector('[data-handrail="nav_notebooks"]').click();
  });
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.equal(await page.$eval("#hr-trail li.now", (node) => node.dataset.step), "1", "a script's click is not the person's");
  await page.close();
  await close();
});

test("Show me opens the screen and panel, and Do it for me ends on the plan card, which only a real click approves", async () => {
  const { page, close } = await open();
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 5 });
  });
  await page.waitForSelector('#hr-trail [data-hr-act="show"]');
  await click(page, '#hr-trail [data-hr-act="show"]');
  await expectStep(page, 5, "btn_create_experiment");
  await click(page, '#hr-trail [data-hr-act="doit"]');
  await page.waitForSelector("#hr-trail form");
  await page.select('#hr-trail [name="notebook"]', "Assay development");
  await page.type('#hr-trail [name="title"]', "Plate edge effect");
  await click(page, '#hr-trail button[type="submit"]');
  await page.waitForSelector("#plan-card:not([hidden])", { timeout: 3000 });
  const before = await page.evaluate(async () => (await import("/js/app.js")).App.page.getState().experiments.length);
  assert.equal(before, 3, "nothing was created before the person approves");
  await page.evaluate(() => document.querySelector('[data-handrail="btn_plan_approve"]').click());
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(await page.evaluate(async () => (await import("/js/app.js")).App.page.getState().experiments.length), 3, "a script cannot approve the card");
  await click(page, '[data-handrail="btn_plan_approve"]');
  await page.waitForFunction(async () => (await import("/js/app.js")).App.page.getState().experiments.length === 4, { timeout: 3000 });
  assert.equal(await page.evaluate(async () => (await import("/js/app.js")).App.page.audit().at(-1).via), "agent", "the trail says the assistant path did it");
  await page.close();
  await close();
});

test("with the trail and halo up, the chat input is still the top element at its centre", async () => {
  const { page, close } = await open();
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 1 });
  });
  await page.waitForSelector('#hr-trail [data-hr-act="next"]');
  const reachable = await page.evaluate(async () => {
    const input = document.querySelector("#ns-input");
    input.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = input.getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === input;
  });
  assert.equal(reachable, true);
  await page.close();
  await close();
});

