import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openHub, startTrio } from "./trio.mjs";

// Adding a site by address: hostile addresses are refused before anything is contacted, and a
// site that is not there is shown as refused, with the reason, and can be removed.
let env;
before(async () => { env = await startTrio(); });
after(async () => { await env?.stop(); });

test("hub add: hostile and malformed addresses are refused before anything is contacted", async () => {
  const { page } = await openHub(env.browser);
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  for (const bad of ["javascript:alert(1)", "https://user:pass@evil.example", "http://evil.example", "https://evil.example/?x=1", "file:///etc/passwd"]) {
    await page.$eval("#site-input", (node) => { node.value = ""; });
    await page.$eval("#site-message", (node) => { node.textContent = ""; });
    await page.type("#site-input", bad);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#site-message").textContent.length > 8 && document.querySelector("#site-message").textContent !== "Checking…", { timeout: 5000 });
    assert.equal(await page.$$eval(".site-card", (nodes) => nodes.length), 2, `${bad} was not added`);
  }
  assert.equal(requests.filter((url) => /evil\.example/.test(url)).length, 0, "no request ever went to a refused address");
  await page.close();
});

test("hub add: a site that is not there is shown as refused with the reason, and can be removed", async () => {
  const { page } = await openHub(env.browser);
  await page.type("#site-input", "http://127.0.0.1:8999");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector('[data-site="http://127.0.0.1:8999"]')?.dataset.status === "refused", { timeout: 20000 });
  assert.match(await page.$eval('[data-site="http://127.0.0.1:8999"]', (node) => node.textContent), /could not be reached/);
  await page.click('[data-site="http://127.0.0.1:8999"] [data-site-act="remove"]');
  await page.waitForFunction(() => document.querySelectorAll(".site-card").length === 2);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.hubsites), "2");
  await page.close();
});

test("hub add: an address the visitor added is remembered as an address only, and checked again on reload", async () => {
  const { page } = await openHub(env.browser);
  await page.type("#site-input", "http://127.0.0.1:8998");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector('[data-site="http://127.0.0.1:8998"]')?.dataset.status === "refused", { timeout: 20000 });
  const stored = await page.evaluate(() => localStorage.getItem("handrail.hub.sites.v1"));
  assert.equal(stored, JSON.stringify(["http://127.0.0.1:8998"]), "only the address is stored");
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.querySelector('[data-site="http://127.0.0.1:8998"]')?.dataset.status === "refused", { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.close();
});
