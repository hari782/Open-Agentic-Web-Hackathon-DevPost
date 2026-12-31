import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { real } from "./helpers.mjs";
import { BENCH, LAB, ask, openHub, startTrio } from "./trio.mjs";

// The Hub as a site-connection hub, tested in a real browser across three different origins.
let env;
before(async () => { env = await startTrio(); });
after(async () => { await env?.stop(); });

test("hub sites: both built-in sites show as connected, with what each shares and what the Hub never does", async () => {
  const { page, errors } = await openHub(env.browser);
  const cards = await page.$$eval(".site-card", (nodes) => nodes.map((node) => ({ site: node.dataset.site, status: node.dataset.status, text: node.textContent })));
  assert.deepEqual(cards.map((one) => [one.site, one.status]), [[BENCH, "connected"], [LAB, "connected"]]);
  assert.match(cards[0].text, /Publishes \d+ how-to procedures/);
  assert.match(cards[1].text, /Create a project/);
  assert.match(cards[0].text, /Shares with the Hub: only how a task is done/);
  assert.match(cards[0].text, /The Hub never edits it or signs anything on it/);
  assert.match(cards[0].text, /Its bridge lists this Hub as allowed to ask/, "read from Benchwise's own caller list, not assumed");
  assert.match(cards[1].text, /Its bridge lists this Hub as allowed to ask/);
  assert.deepEqual(real(errors), []);
  await page.close();
});

test("hub sites: a question only one site publishes goes there with the reason, then a consent card, then answers", async () => {
  const { page } = await openHub(env.browser);
  await ask(page, "How do I create a notebook?", []);
  await page.waitForSelector('#ask-out [data-ask-act="allow"]', { timeout: 8000 });
  assert.equal(await page.$('#ask-out [data-ask-act="choose"]'), null, "no 'which site?' when only one site can answer");
  const card = await page.$eval("#ask-out", (node) => node.textContent);
  assert.match(card, /Contact Benchwise on your behalf/);
  assert.match(card, /Why this site: Benchwise is the only connected site that publishes a procedure/);
  assert.match(card, /only this question, .How do I create a notebook\?./);
  assert.match(card, /No AI model is used/);
  await page.click('#ask-out [data-ask-act="allow"]');
  await page.waitForSelector("#ask-out a", { timeout: 15000 });
  assert.equal(await page.$eval("#ask-out a", (node) => node.href), `${BENCH}/index.html#handrail=create_notebook`);
  const text = await page.$eval("#ask-out", (node) => node.textContent);
  assert.match(text, /Create a notebook/);
  assert.match(text, /Why this answer: Benchwise matched your words/);
  await page.close();
});

test("hub sites: a question that names LabTrack goes straight to LabTrack and gets LabTrack's own link", async () => {
  const { page } = await openHub(env.browser);
  await ask(page, "How do I create a project in LabTrack?", [{ act: "allow" }]);
  await page.waitForSelector("#ask-out a", { timeout: 15000 });
  assert.equal(await page.$eval("#ask-out a", (node) => node.href), `${LAB}/index.html#handrail=create_project`);
  assert.match(await page.$eval("#ask-out", (node) => node.textContent), /LabTrack: Create a project/);
  await page.close();
});

test("hub sites: Decline sends nothing, and a request a site cannot do shows no link and says what it can do", async () => {
  const { page } = await openHub(env.browser);
  await ask(page, "Export everything to a spreadsheet from LabTrack", [{ act: "decline" }]);
  await page.waitForFunction(() => /Declined\. Nothing was sent to LabTrack/.test(document.querySelector("#ask-out").textContent));
  assert.equal(await page.$("#ask-out a"), null);
  await ask(page, "Export everything to a spreadsheet from LabTrack", [{ act: "allow" }]);
  await page.waitForFunction(() => /What LabTrack can do/.test(document.querySelector("#ask-out").textContent), { timeout: 15000 });
  assert.equal(await page.$("#ask-out a"), null, "a refusal never carries a link");
  await page.close();
});
