import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startCsp } from "./csp-setup.mjs";

let env;
before(async () => { env = await startCsp(); });
after(async () => { await env?.stop(); });

test("the page CSP header is actually sent on both sites", async () => {
  for (const base of [env.bench.url, env.hub.url]) {
    const csp = (await fetch(`${base}/`)).headers.get("content-security-policy") || "";
    assert.match(csp, /script-src 'self' blob:/, base);
    assert.match(csp, /frame-ancestors 'none'/, base);
    assert.match(csp, /object-src 'none'/, base);
    assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, "inline scripts stay blocked");
    assert.doesNotMatch(csp, /script-src[^;]*'unsafe-eval'/, "eval stays blocked");
  }
});

test("benchwise under its CSP: the page, the chat panel and the guide work with ZERO violations", async () => {
  const { page, errors } = await env.open(`${env.bench.url}/`);
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  assert.doesNotMatch(await page.$eval("#assistant-status", (node) => node.textContent), /could not load/i);
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 1 });
  });
  await page.waitForSelector(".hr-halo");
  assert.deepEqual(await page.violations(), []);
  assert.deepEqual(errors, []);
  await page.close();
});

test("benchwise under its CSP: the plan card and the sign-off dialog work", async () => {
  const { page } = await env.open(`${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.proposePlan({ title: "Create one notebook", steps: [{ kind: "create_notebook", title: "CSP check notebook", project: "X" }] });
    App.page.setPersona("witness");
    App.page.openView("experiment", "EXP-0398");
  });
  await page.waitForSelector("#plan-card:not([hidden])");
  await page.evaluate(() => document.querySelector('[data-handrail="btn_sign_off"]').click());
  await page.waitForSelector("dialog.hr-sign[open]");
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.violations(), []);
  await page.close();
});

test("hub under its CSP: the page, the chat panel and the link guard work with ZERO violations", async () => {
  const { page, errors } = await env.open(`${env.hub.url}/`);
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  await page.waitForFunction(() => document.documentElement.dataset.linkguard === "ready", { timeout: 10000 });
  assert.deepEqual(await page.violations(), []);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the Hub's browser can still call Benchwise's bridge under both CSPs", async () => {
  const { page } = await env.open(`${env.hub.url}/`);
  const answer = await page.evaluate(async (bridgeUrl) => {
    const { ActionBridgeClient } = await import("/runtime/action-transport.js");
    const client = new ActionBridgeClient(bridgeUrl, "Benchwise");
    try {
      await client.connect();
      return await client.request("execute", { name: "find_procedure", args: { request: "How do we get EXP-0398 witnessed?" }, requestId: `r-${Math.random()}`, slyData: {} });
    } finally {
      client.dispose();
    }
  }, "http://127.0.0.1:8080/bridge/action-bridge.html");
  assert.equal(answer.found, true);
  assert.equal(answer.procedureId, "request_witness_signoff");
  assert.deepEqual(await page.violations(), []);
  await page.close();
});
