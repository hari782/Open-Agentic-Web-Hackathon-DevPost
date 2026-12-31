import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { BENCH, HUB, startPair } from "./pair.mjs";
import { openPage, real } from "./helpers.mjs";

let pair;
before(async () => { pair = await startPair(); });
after(async () => { await pair?.stop(); });

/**
 * Open the Hub in its own browser context, and count what it asks Benchwise for.
 *
 * :return: {page, errors, asked, close}.
 */
async function openHub() {
  const context = await pair.browser.createBrowserContext();
  const asked = [];
  const opened = await openPage(context, `${HUB}/`);
  opened.page.on("request", (request) => {
    if (request.url().startsWith(BENCH)) {
      asked.push(request.url());
    }
  });
  await opened.page.waitForFunction(() => document.documentElement.dataset.hubdemo === "ready", { timeout: 10000 });
  return { ...opened, asked, close: () => context.close() };
}

test("the Hub shows the scripted-demo button on each needed deliverable, and on no delivered one", async () => {
  const { page, errors, close } = await openHub();
  const labels = await page.$$eval("[data-demo-for]", (nodes) => nodes.map((node) => node.dataset.demoFor));
  assert.deepEqual(labels, ["D-101", "D-103"]);
  assert.match(await page.$eval('[data-demo-for="D-101"]', (node) => node.textContent), /Scripted demo, no AI model/);
  assert.deepEqual(real(errors), []);
  await page.close();
  await close();
});

test("Decline: the consent card appears, and nothing at all goes to Benchwise", async () => {
  const { page, asked, close } = await openHub();
  await page.click('[data-demo-for="D-101"] [data-demo="ask"]');
  await page.waitForSelector(".demo-consent");
  assert.match(await page.$eval(".demo-consent", (node) => node.textContent), /http:\/\/127\.0\.0\.1:8080/);
  assert.equal(await page.$$eval("iframe", (nodes) => nodes.length), 0, "no bridge frame yet");
  await page.click('[data-demo-for="D-101"] [data-demo="decline"]');
  await new Promise((resolve) => setTimeout(resolve, 800));
  assert.match(await page.$eval('[data-demo-for="D-101"] .demo-out', (node) => node.textContent), /Declined/);
  assert.equal(await page.$$eval("iframe", (nodes) => nodes.length), 0, "no bridge frame after Decline");
  assert.deepEqual(asked, [], "not one request reached Benchwise");
  await page.close();
  await close();
});

test("Allow: the real bridge answers, the Hub builds the link itself, and it opens the guided walkthrough on Benchwise", async () => {
  const { page, errors, asked, close } = await openHub();
  await page.click('[data-demo-for="D-101"] [data-demo="ask"]');
  await page.waitForSelector(".demo-consent");
  await page.click('[data-demo-for="D-101"] [data-demo="allow"]');
  await page.waitForSelector('[data-demo-for="D-101"] a.procedure-link', { timeout: 15000 });
  const href = await page.$eval('[data-demo-for="D-101"] a.procedure-link', (node) => node.href);
  assert.equal(href, `${BENCH}/index.html#handrail=log_assay_entry&key=EXP-0412`);
  assert.ok((await page.$$eval('[data-demo-for="D-101"] .demo-steps li', (nodes) => nodes.length)) > 3, "Benchwise's real steps are listed");
  assert.ok(asked.some((url) => url.includes("/bridge/")), "the call really went through Benchwise's bridge");
  assert.deepEqual(real(errors), [], "no CSP violation, failed request or page error on the Hub");
  const benchPage = await openPage(pair.browser, href);
  await benchPage.page.waitForSelector("#hr-trail:not([hidden])", { timeout: 10000 });
  assert.match(await benchPage.page.$eval("#hr-trail", (node) => node.textContent), /Log an assay result with sample metadata/);
  assert.match(await benchPage.page.$eval("#link-banner", (node) => node.textContent), /Opened a Procedure Link/);
  await benchPage.page.close();
  await page.close();
  await close();
});

test("the second deliverable asks about its own experiment", async () => {
  const { page, close } = await openHub();
  await page.click('[data-demo-for="D-103"] [data-demo="ask"]');
  await page.click('[data-demo-for="D-103"] [data-demo="allow"]');
  await page.waitForSelector('[data-demo-for="D-103"] a.procedure-link', { timeout: 15000 });
  assert.equal(await page.$eval('[data-demo-for="D-103"] a.procedure-link', (node) => node.href), `${BENCH}/index.html#handrail=log_assay_entry&key=EXP-0413`);
  await page.close();
  await close();
});
