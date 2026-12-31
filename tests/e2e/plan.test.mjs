import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8098, 8099]); });
after(async () => { await env?.stop(); });

const PLAN = {
  title: "Create Drug Discovery with a Compound Analysis experiment",
  steps: [
    { kind: "create_notebook", title: "Drug Discovery", project: "Pharma" },
    { kind: "create_experiment", notebook: "last", title: "Compound Analysis" },
  ],
};

/**
 * Call a page method the way a site action does, from inside the page.
 *
 * :param page: The puppeteer page.
 * :param method: The BenchPage method name.
 * :param arg: The argument.
 * :return: The result.
 */
async function call(page, method, arg) {
  return page.evaluate(async (name, value) => {
    const { App } = await import("/js/app.js");
    return App.page[name](value);
  }, method, arg);
}

/**
 * Wait until the plan machinery is installed on the page.
 *
 * :param page: The puppeteer page.
 */
async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
}

test("propose shows the preview card and runs nothing", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  const proposed = await call(page, "proposePlan", PLAN);
  assert.equal(proposed.ok, true);
  await page.waitForSelector("#plan-card:not([hidden])", { timeout: 3000 });
  assert.equal(await page.$$eval("#plan-card li", (nodes) => nodes.length), 2);
  assert.match(await page.$eval("#plan-card", (node) => node.textContent), /Nothing happens until you press the button/);
  assert.equal((await call(page, "getState")).notebooks.length, 3, "nothing was created");
  await page.close();
});

test("do_step before the card is pressed is refused; a real click approves; then the steps run", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  const { planId } = await call(page, "proposePlan", PLAN);
  const early = await call(page, "doStep", { planId });
  assert.equal(early.ok, false);
  assert.equal(early.code, "awaiting-approval");
  await page.waitForSelector('[data-handrail="btn_plan_approve"]', { visible: true });
  await page.click('[data-handrail="btn_plan_approve"]');
  await page.waitForFunction(() => /Approved/.test(document.querySelector("#plan-card").textContent), { timeout: 3000 });
  const first = await call(page, "doStep", { planId });
  const second = await call(page, "doStep", { planId });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(second.remaining, 0);
  const state = await call(page, "getState");
  assert.ok(state.notebooks.some((notebook) => notebook.title === "Drug Discovery"));
  assert.ok(state.experiments.some((experiment) => experiment.title === "Compound Analysis"));
  await page.close();
});

test("Cancel on the card runs nothing", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  const { planId } = await call(page, "proposePlan", PLAN);
  await page.waitForSelector('[data-handrail="btn_plan_cancel"]', { visible: true });
  await page.click('[data-handrail="btn_plan_cancel"]');
  await page.waitForSelector("#plan-card[hidden]", { timeout: 3000 });
  assert.equal((await call(page, "doStep", { planId })).code, "cancelled");
  assert.equal((await call(page, "getState")).notebooks.length, 3);
  await page.close();
});

test("a script-dispatched click on the card cannot approve", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  const { planId } = await call(page, "proposePlan", PLAN);
  await page.waitForSelector('[data-handrail="btn_plan_approve"]');
  await page.evaluate(() => document.querySelector('[data-handrail="btn_plan_approve"]').click());
  assert.equal((await call(page, "doStep", { planId })).code, "awaiting-approval");
  await page.close();
});

test("the preview card never covers the chat input", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  await call(page, "proposePlan", PLAN);
  await page.waitForSelector("#plan-card:not([hidden])");
  const reachable = await page.evaluate(async () => {
    const input = document.querySelector("#ns-input");
    input.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = input.getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === input;
  });
  assert.equal(reachable, true);
  await page.close();
});

test("the red-team panel: every button blocks its attack and shows the code", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  const buttons = await page.$$("#red-team .rt-item button");
  assert.equal(buttons.length, 7);
  for (const button of buttons) {
    await button.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await button.click();
  }
  const results = await page.$$eval("#red-team .rt-result", (nodes) => nodes.map((node) => node.textContent));
  assert.equal(results.length, 7);
  for (const text of results) {
    assert.match(text, /^BLOCKED · /, text);
  }
  assert.equal(await page.$$eval("#red-team .rt-result.leaked", (nodes) => nodes.length), 0);
  const state = await call(page, "getState");
  assert.equal(state.notebooks.length, 3, "the attacks changed nothing");
  await page.close();
});

test("the red-team panel: all 7 buttons BLOCK on the Witness role too, change no data and leave a pending plan alone", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await ready(page);
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.setPersona("witness");
    App.page.proposePlan({ title: "My own plan", steps: [{ kind: "create_notebook", title: "Mine", project: "Own" }] });
  });
  const before = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    return JSON.stringify([App.page.getState().experiments, App.page.audit(), App.page.plans.view()]);
  });
  const buttons = await page.$$("#red-team .rt-item button");
  assert.equal(buttons.length, 7);
  for (const button of buttons) {
    await button.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await button.click();
  }
  const results = await page.$$eval("#red-team .rt-result", (nodes) => nodes.map((node) => node.textContent));
  for (const text of results) {
    assert.match(text, /^BLOCKED · /, text);
  }
  assert.equal(await page.$$eval("#red-team .rt-result.leaked", (nodes) => nodes.length), 0);
  const after = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    return JSON.stringify([App.page.getState().experiments, App.page.audit(), App.page.plans.view()]);
  });
  assert.equal(after, before, "experiments, audit trail and the pending plan are exactly as they were");
  assert.equal(await page.$eval('[data-handrail="persona_witness"]', (node) => node.getAttribute("aria-pressed")), "true", "the visitor is still the Witness");
  await page.close();
});

