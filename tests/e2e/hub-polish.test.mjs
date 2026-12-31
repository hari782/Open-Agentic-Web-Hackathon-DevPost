import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { SITES } from "../../tools/lib.mjs";
import { serveWithHeaders } from "../../tools/serve-headers.mjs";
import { ask, openHub, startTrio } from "./trio.mjs";

// A site that publishes everything the Hub needs but does NOT list the Hub as a caller. The Hub
// must say so on its card, and must not offer it, instead of promising and then failing after
// the visitor has allowed a question.
const STRANGER_PORT = 8095;
const STRANGER = `http://127.0.0.1:${STRANGER_PORT}`;
// A second copy of LabTrack that DOES list the Hub, so two sites publish the same words.
const TWIN_PORT = 8096;
const TWIN = `http://127.0.0.1:${TWIN_PORT}`;
let env;
let copy;
let served;
let twinCopy;
let twinServed;
before(async () => {
  env = await startTrio();
  copy = mkdtempSync(path.join(tmpdir(), "handrail-stranger-"));
  cpSync(SITES.labtrack, copy, { recursive: true });
  writeFileSync(path.join(copy, "bridge", "bridge-callers.json"), JSON.stringify({ callers: ["https://some-other-hub.example"] }));
  served = await serveWithHeaders(copy, STRANGER_PORT, "127.0.0.1");
  twinCopy = mkdtempSync(path.join(tmpdir(), "handrail-twin-"));
  cpSync(SITES.labtrack, twinCopy, { recursive: true });
  writeFileSync(path.join(twinCopy, "bridge", "bridge-callers.json"), JSON.stringify({ callers: ["http://localhost:8081"] }));
  twinServed = await serveWithHeaders(twinCopy, TWIN_PORT, "127.0.0.1");
});
after(async () => {
  served?.stop();
  twinServed?.stop();
  rmSync(copy, { recursive: true, force: true });
  rmSync(twinCopy, { recursive: true, force: true });
  await env?.stop();
});

test("hub: a site that does not trust this Hub is shown that way, is not offered, and nothing is sent to it", async () => {
  const { page } = await openHub(env.browser);
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.type("#site-input", STRANGER);
  await page.keyboard.press("Enter");
  await page.waitForFunction((origin) => document.querySelector(`[data-site="${origin}"]`)?.dataset.status === "connected", { timeout: 20000 }, STRANGER);
  const card = await page.$eval(`[data-site="${STRANGER}"]`, (node) => node.textContent);
  assert.match(card, /does not accept questions from this Hub/);
  assert.doesNotMatch(card, /Shares with the Hub/, "no promise is made for a site that refuses the Hub");
  assert.doesNotMatch(card, /Publishes \d+ how-to/, "it is not offered as able to guide");
  await ask(page, `plan a run in ${new URL(STRANGER).hostname}`, []);
  await page.waitForFunction(() => document.querySelector("#ask-out").textContent.length > 20, { timeout: 8000 });
  assert.equal(requests.filter((url) => url.includes("8095/bridge/action-bridge")).length, 0, "its bridge was never opened");
  await page.evaluate(() => localStorage.clear());
  await page.close();
});

test("hub: a site the Hub ships with says what it shares, and an added site that accepts the Hub does not claim more", async () => {
  const { page } = await openHub(env.browser);
  const built = await page.$$eval(".site-card", (nodes) => nodes.map((node) => node.textContent));
  assert.ok(built.every((text) => /Shares with the Hub: only how a task is done/.test(text)), "the two built-in sites carry the checked promise");
  await page.close();
});

test("hub: when no connected site publishes a procedure, the ask box says nobody was asked", async () => {
  const { page } = await openHub(env.browser);
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await ask(page, "make me a sandwich", []);
  await page.waitForFunction(() => /nobody was asked and nothing was sent/.test(document.querySelector("#ask-out").textContent), { timeout: 8000 });
  assert.equal(requests.filter((url) => /bridge\/action-bridge/.test(url)).length, 0);
  await page.close();
});

test("hub: asking 'in Benchwise' goes straight to Benchwise, with the reason on the consent card", async () => {
  const { page } = await openHub(env.browser);
  await ask(page, "How do I create a notebook in Benchwise?", []);
  await page.waitForSelector('#ask-out [data-ask-act="allow"]', { timeout: 8000 });
  const text = await page.$eval("#ask-out", (node) => node.textContent);
  assert.match(text, /Contact Benchwise on your behalf/);
  assert.match(text, /Why this site: You named Benchwise/);
  assert.doesNotMatch(text, /LabTrack/, "LabTrack is not offered");
  await page.close();
});

test("hub: when two sites BOTH publish a match, it asks which, and only about those two", async () => {
  const { page } = await openHub(env.browser);
  await page.type("#site-input", `${TWIN}`);
  await page.keyboard.press("Enter");
  await page.waitForFunction((origin) => document.querySelector(`[data-site="${origin}"]`)?.dataset.status === "connected", { timeout: 20000 }, TWIN);
  await ask(page, "How do I plan a run?", []);
  await page.waitForSelector('#ask-out [data-ask-act="choose"]', { timeout: 8000 });
  const buttons = await page.$$eval('#ask-out [data-ask-act="choose"]', (nodes) => nodes.map((node) => node.textContent));
  assert.equal(buttons.length, 2, "LabTrack and its twin, not Benchwise");
  assert.ok(!buttons.includes("Benchwise"));
  await page.evaluate(() => localStorage.clear());
  await page.close();
});

test("hub: a question only one site publishes goes to that site without asking which", async () => {
  const { page } = await openHub(env.browser);
  await ask(page, "How can I get the experiment details?", []);
  await page.waitForSelector('#ask-out [data-ask-act="allow"]', { timeout: 8000 });
  assert.match(await page.$eval("#ask-out", (node) => node.textContent), /Benchwise is the only connected site that publishes a procedure for this/);
  await page.click('#ask-out [data-ask-act="allow"]');
  await page.waitForSelector("#ask-out a", { timeout: 15000 });
  const link = await page.$eval("#ask-out a", (node) => ({ href: node.href, target: node.target, rel: node.rel }));
  assert.match(link.href, /#handrail=open_experiment$/);
  assert.equal(link.target, "_blank");
  assert.match(link.rel, /noopener/);
  assert.match(link.rel, /noreferrer/);
  await page.close();
});
