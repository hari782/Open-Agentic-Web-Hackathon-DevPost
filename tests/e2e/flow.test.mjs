import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, press, real, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8092, 8093]); });
after(async () => { await env?.stop(); });

test("benchwise: the witness flow, request then sign through the page's own dialog", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await press(page, "nav_experiments");
  await press(page, "btn_open_experiment", "EXP-0412");
  await press(page, "btn_request_witness");
  assert.match(await page.$eval(".chip-awaiting_witness", (node) => node.textContent), /Awaiting/);
  await press(page, "persona_witness");
  await press(page, "btn_sign_off");
  await page.waitForSelector("dialog.hr-sign[open]", { timeout: 3000 });
  assert.match(await page.$eval("dialog.hr-sign h2", (node) => node.textContent), /Sign this experiment/);
  assert.equal(await page.$eval("dialog.hr-sign", (node) => node.contains(document.activeElement)), true, "focus is inside the dialog");
  await page.click("dialog.hr-sign button:not(.assistant-decline)");
  await page.waitForSelector(".signed-banner", { timeout: 5000 });
  assert.match(await page.$eval(".signed-banner", (node) => node.textContent), /witness/);
  await page.close();
});

test("benchwise: signing as the scientist is refused with the reason", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  let message = "";
  page.on("dialog", async (dialog) => { message = dialog.message(); await dialog.dismiss(); });
  await press(page, "nav_experiments");
  await press(page, "btn_open_experiment", "EXP-0398");
  await press(page, "btn_sign_off");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.match(message, /Witness role/);
  assert.equal(await page.$("dialog.hr-sign"), null, "no confirmation is offered for a step that cannot work");
  await page.close();
});

test("benchwise: pressing Escape on the sign-off dialog means No and changes nothing", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await press(page, "persona_witness");
  await press(page, "nav_experiments");
  await press(page, "btn_open_experiment", "EXP-0398");
  await press(page, "btn_sign_off");
  await page.waitForSelector("dialog.hr-sign[open]");
  await page.keyboard.press("Escape");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(await page.$("dialog.hr-sign"), null);
  assert.equal(await page.$(".signed-banner"), null);
  await page.close();
});

test("benchwise: Enter on the dialog's opening focus does not sign", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await press(page, "persona_witness");
  await press(page, "nav_experiments");
  await press(page, "btn_open_experiment", "EXP-0398");
  await press(page, "btn_sign_off");
  await page.waitForSelector("dialog.hr-sign[open]");
  await page.keyboard.press("Enter");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(await page.$(".signed-banner"), null, "a stray Enter must never sign");
  await page.keyboard.press("Escape");
  await page.close();
});

test("benchwise: the assistant mounts and the checker's chat marks exist", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  assert.ok(await page.$("#ns-send"));
  assert.doesNotMatch(await page.$eval("#assistant-status", (node) => node.textContent), /could not load/i);
  await page.close();
});

test("hub: renders three deliverables and mounts the assistant with no errors", async () => {
  const { page, errors } = await openPage(env.browser, `${env.hub.url}/`);
  assert.equal(await page.$$eval("#deliverable-list .card", (nodes) => nodes.length), 3);
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  assert.deepEqual(real(errors), []);
  await page.close();
});

test("both sites publish their public files with CORS *", async () => {
  for (const [base, network] of [[env.bench.url, "benchwise"], [env.hub.url, "consortium_hub"]]) {
    for (const file of ["agent-manifest.json", `${network}.network.json`, "links.json"]) {
      const response = await fetch(`${base}/${file}`);
      assert.equal(response.status, 200, `${base}/${file}`);
      assert.equal(response.headers.get("access-control-allow-origin"), "*", `${file} CORS`);
    }
  }
});

