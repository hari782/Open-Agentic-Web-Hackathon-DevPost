import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press } from "./helpers.mjs";
import { startLab } from "./lab-env.mjs";

// LabTrack's guidance, tested in a real browser: the ring, the refusals, Procedure Links and a
// whole walkthrough done with real clicks and typing.
let env;
before(async () => { env = await startLab(8151); });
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

test("labtrack guide: it points at a real control with a ring that sits on it", async () => {
  const { page } = await open();
  const found = await call(page, "findProcedure", "How do I plan a run?");
  assert.equal(found.candidates[0].id, "plan_run");
  assert.equal((await call(page, "showStep", { procedureId: "plan_run", step: 1 })).ok, true);
  await page.waitForSelector(".hr-halo");
  const gap = await page.evaluate(() => {
    const ring = document.querySelector(".hr-halo").getBoundingClientRect();
    const box = document.querySelector('[data-handrail="nav_projects"]').getBoundingClientRect();
    return Math.max(Math.abs(box.left - 8 - ring.left), Math.abs(box.top - 8 - ring.top));
  });
  assert.ok(gap < 4, `the ring is on the control (${gap}px off)`);
  await page.close();
});

test("labtrack guide: an unsupported request is refused on screen, naming LabTrack and not another site", async () => {
  const { page } = await open();
  const found = await call(page, "findProcedure", "Export this project to my other app");
  assert.equal(found.refused, true);
  assert.match(found.reason, /^LabTrack has no control/);
  const trail = await page.$eval("#hr-trail", (node) => node.textContent);
  assert.match(trail, /What LabTrack can do/);
  assert.doesNotMatch(trail, /Benchwise/);
  assert.equal(await page.$(".hr-halo"), null);
  await page.close();
});

test("labtrack guide: a Procedure Link opens the right walkthrough, and a bad one is refused on screen", async () => {
  const good = await open("#handrail=create_project");
  assert.match(await good.page.$eval("#link-banner", (node) => node.textContent), /Opened a Procedure Link: Create a project/);
  await good.page.waitForSelector(".hr-halo");
  await good.page.close();
  const bad = await open("#handrail=plan_run&steps=1,2");
  assert.match(await bad.page.$eval("#link-banner", (node) => node.textContent), /extra parts/);
  assert.equal(await bad.page.$(".hr-halo"), null);
  await bad.page.close();
});

test("labtrack guide: the whole create-a-project walkthrough works by real clicks and typing, step by step", async () => {
  const { page } = await open("#handrail=create_project");
  const on = async (mark) => page.waitForFunction(async (wanted) => {
    const { App } = await import("/js/app.js");
    return App.page.guide.spotlight.targets[0]?.dataset.handrail === wanted;
  }, { timeout: 5000 }, mark);
  await on("nav_projects");
  await page.click('[data-handrail="nav_projects"]');
  await on("btn_new_project");
  await page.click('[data-handrail="btn_new_project"]');
  await on("fld_project_name");
  await page.type('[data-handrail="fld_project_name"]', "Walkthrough project");
  await on("fld_project_owner");
  await page.type('[data-handrail="fld_project_owner"]', "Dr. Guide");
  await on("btn_create_project");
  await page.click('[data-handrail="btn_create_project"]');
  await page.waitForFunction(() => /last step/.test(document.querySelector("#hr-trail").textContent), { timeout: 5000 });
  assert.equal((await call(page, "getState")).projects.length, 3);
  await page.close();
});

test("labtrack guide: an assistant write is marked via assistant in the activity log", async () => {
  const { page } = await open();
  await page.evaluate(async () => (await import("/js/app.js")).App.page.createProject({ name: "By the assistant", owner: "Dr. Bot" }, "agent"));
  await press(page, "nav_log");
  assert.match(await page.$eval("#screen", (node) => node.textContent), /By the assistant/);
  assert.equal(await page.$$eval(".chip-agent", (nodes) => nodes.length), 1);
  await page.close();
});

test("labtrack guide: 'Show me' brings up the form that holds the control, and never types or saves", async () => {
  const { page } = await open();
  await call(page, "findProcedure", "How do I add a sample to the freezer inventory?");
  await page.evaluate(async () => (await import("/js/app.js")).App.page.openView("inventory"));
  await call(page, "showStep", { procedureId: "add_sample", step: 2 });
  await page.waitForSelector('#hr-trail [data-hr-act="show"]');
  await page.click('#hr-trail [data-hr-act="show"]');
  const before = (await call(page, "getState")).samples.length;
  await call(page, "showStep", { procedureId: "add_sample", step: 3 });
  const result = await page.evaluate(async () => (await import("/js/app.js")).App.page.guide.walk.actions.show({ procedureId: "add_sample", step: 3, key: undefined }));
  assert.equal(result, undefined);
  assert.equal((await call(page, "getState")).samples.length, before, "pointing saved nothing");
  assert.equal(await page.$eval("form[data-form=add-sample]", (node) => node.hidden), false, "the form was brought up");
  await page.close();
});
