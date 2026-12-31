import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press, real, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8096, 8097]); });
after(async () => { await env?.stop(); });

/**
 * Wait until the guide has booted (procedures.json loaded and validated).
 *
 * :param page: The puppeteer page.
 */
async function guideReady(page) {
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
}

/**
 * Call a registered site action the way the runtime does, through the page object.
 *
 * :param page: The puppeteer page.
 * :param name: "findProcedure" or "showStep".
 * :param arg: The argument.
 * :return: The action's result.
 */
async function callPage(page, name, arg) {
  return page.evaluate(async (method, value) => {
    const { App } = await import("/js/app.js");
    return App.page[method](value);
  }, name, arg);
}

test("guide boots from procedures.json with no console errors", async () => {
  const { page, errors } = await openPage(env.browser, `${env.bench.url}/`);
  await guideReady(page);
  assert.deepEqual(real(errors), []);
  await page.close();
});

test("find + show_step puts a real halo ring on the real control", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await guideReady(page);
  const found = await callPage(page, "findProcedure", "How do I create a new experiment?");
  assert.equal(found.candidates[0].id, "create_experiment");
  const shown = await callPage(page, "showStep", { procedureId: "create_experiment", step: 1 });
  assert.equal(shown.ok, true);
  await page.waitForSelector(".hr-halo", { timeout: 3000 });
  const [halo, target] = await page.evaluate(() => {
    const ring = document.querySelector(".hr-halo").getBoundingClientRect();
    const nav = document.querySelector('[data-handrail="nav_notebooks"]').getBoundingClientRect();
    return [{ x: ring.left, y: ring.top, w: ring.width, h: ring.height }, { x: nav.left, y: nav.top, w: nav.width, h: nav.height }];
  });
  assert.ok(Math.abs(halo.x - (target.x - 8)) < 3 && Math.abs(halo.y - (target.y - 8)) < 3, "ring is placed on the control");
  assert.ok(Math.abs(halo.w - (target.w + 16)) < 3, "ring matches the control's width");
  assert.equal(await page.$eval("#hr-trail", (node) => node.hidden), false);
  await page.close();
});

test("a step for a control that is not on screen is refused, with the code shown", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await guideReady(page);
  const result = await callPage(page, "showStep", { procedureId: "create_experiment", step: 4 });
  assert.equal(result.ok, false);
  assert.equal(result.code, "not-on-page");
  assert.match(await page.$eval("#hr-trail", (node) => node.textContent), /not-on-page/);
  assert.equal(await page.$(".hr-halo"), null);
  await page.close();
});

test("the guide never covers the chat box: the chat input is still clickable with a halo up", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await guideReady(page);
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  await callPage(page, "showStep", { procedureId: "create_experiment", step: 1 });
  await page.waitForSelector(".hr-halo");
  const reachable = await page.evaluate(async () => {
    const input = document.querySelector("#ns-input");
    input.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = input.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit === input;
  });
  assert.equal(reachable, true, "nothing covers the chat input");
  await page.close();
});

test("Take the tour: labelled scripted, shows every stage in a real browser, never signs, and puts the notebook back", async () => {
  const context = await env.browser.createBrowserContext();
  const { page, errors } = await openPage(context, `${env.bench.url}/`);
  await guideReady(page);
  assert.match(await page.$eval("#take-tour", (node) => node.textContent), /Scripted tour, no AI model/);
  // The visitor's own work, which the tour must leave alone.
  await page.evaluate(async () => {
    window.__tourDelay = 450;
    const { App } = await import("/js/app.js");
    App.page.createNotebook({ title: "My own notebook", project: "Mine" });
    App.page.openView("plates");
  });
  const before = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    return JSON.stringify([App.page.getState(), App.page.audit(), App.page.ui.view]);
  });
  const seen = new Set();
  await page.evaluate(() => {
    window.__seen = new Set();
    const watch = () => {
      if (document.querySelector("#plan-card:not([hidden]) [data-handrail=\"btn_plan_approve\"]")) window.__seen.add("planCard");
      if (document.querySelector("dialog.hr-sign[open]")) window.__seen.add("signDialog");
      if (document.querySelector('#worn-paths [data-state="replaying"]')) window.__seen.add("wornReplay");
      if (document.querySelector('#worn-paths [data-state="offer"]')) window.__seen.add("wornOffer");
      if (document.querySelector("#link-banner:not([hidden])")?.textContent.includes("Opened a Procedure Link")) window.__seen.add("link");
      if (document.querySelector("#tour-extra a")) window.__seen.add("hub");
      if (document.querySelector('.hr-halo + *, .hr-halo')) window.__seen.add("halo");
      if (document.querySelector("#hr-trail .hr-refusal-head")) window.__seen.add("refusal");
    };
    window.__watch = window.setInterval(watch, 40);
  });
  await page.click("#take-tour");
  await page.waitForSelector("#tour-bar:not([hidden])", { timeout: 3000 });
  assert.match(await page.$eval("#tour-bar", (node) => node.textContent), /Scripted tour · no AI model/);
  await page.waitForFunction(() => /That was the scripted tour/.test(document.querySelector("#tour-caption").textContent), { timeout: 60000 });
  const stages = await page.evaluate(() => [...window.__seen]);
  for (const stage of ["planCard", "signDialog", "wornReplay", "wornOffer", "link", "hub", "halo", "refusal"]) {
    assert.ok(stages.includes(stage), `the tour showed: ${stage} (saw ${stages.join(", ")})`);
  }
  const after = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    return JSON.stringify([App.page.getState(), App.page.audit(), App.page.ui.view]);
  });
  assert.equal(after, before, "the visitor's notebook, audit trail and screen are exactly as they were");
  assert.equal(await page.evaluate(async () => (await import("/js/app.js")).App.page.getState().experiments.find((one) => one.id === "EXP-0398").status), "awaiting_witness", "nothing was signed");
  assert.equal(await page.$("dialog.hr-sign"), null, "the sign-off question was closed");
  assert.equal(await page.$(".hr-halo"), null, "no halo is left on screen");
  assert.ok(!(await page.url()).includes("handrail="), "the Procedure Link was taken out of the address bar again");
  assert.equal(await page.evaluate(() => window.localStorage.getItem("handrail.wornpaths.v1")), null, "the replay never touched real history");
  assert.deepEqual(real(errors), []);
  await page.close();
  await context.close();
});

test("Stop tour halfway puts the visitor's notebook back too", async () => {
  const context = await env.browser.createBrowserContext();
  const { page } = await openPage(context, `${env.bench.url}/`);
  await guideReady(page);
  await page.evaluate(async () => {
    window.__tourDelay = 400;
    const { App } = await import("/js/app.js");
    App.page.createNotebook({ title: "My own notebook", project: "Mine" });
  });
  const before = await page.evaluate(async () => JSON.stringify((await import("/js/app.js")).App.page.getState().notebooks));
  await page.click("#take-tour");
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await page.click("#tour-stop");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(await page.evaluate(async () => JSON.stringify((await import("/js/app.js")).App.page.getState().notebooks)), before);
  assert.equal(await page.$eval("#tour-bar", (node) => node.hidden), true);
  await page.close();
  await context.close();
});
