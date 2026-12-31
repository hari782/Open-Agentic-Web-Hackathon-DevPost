// Real-model tests: the Hub with TWO partners. The Hub must route from what each site published
// (not from a list in its prompt), ask which site only when it truly could be either, never call
// both for one question, give no link when no site has a procedure, never end an answer with
// the deliverables table nobody asked for, and keep the consent card in front of every call.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { BENCH, HUB, LAB, modelReady, openChat, start } from "./harness.mjs";
import { say, transcript, transcriptMark } from "./chat-tools.mjs";

let env;
let skip = false;
before(async () => {
  const ready = await modelReady();
  if (!ready.ok) {
    skip = ready.reason;
    return;
  }
  env = await start();
});
after(async () => { await env?.stop(); });

/**
 * Every Procedure Link in the visible chat.
 *
 * :param page: The page.
 * :return: A list of hrefs.
 */
async function links(page) {
  return (await page.$$eval("#ns-msgs a[href]", (nodes) => nodes.map((node) => node.href))).filter((href) => href.includes("handrail="));
}

/**
 * Which partner networks the model called since a mark.
 *
 * :param mark: A transcript mark.
 * :return: A list of tool names that start with the partner's name.
 */
function partners(mark) {
  return transcript(mark).flatMap((entry) => entry.toolCalls.map((call) => call.name)).filter((name) => /^(benchwise|labtrack)/.test(name));
}

test("two partners: a LabTrack-only question goes to LabTrack, with its own link", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const mark = transcriptMark();
  const result = await say(chat, "How do I plan a run?", { consent: "allow", timeout: 180000 });
  assert.equal(result.timedOut, false);
  const found = await links(chat.page);
  assert.ok(found.length >= 1, "a link was given");
  assert.ok(found.every((href) => new URL(href).origin === LAB), "every link opens on LabTrack");
  assert.deepEqual([...new Set(partners(mark))].length <= 1, true, "only one partner was called");
  assert.doesNotMatch(result.answer, /D-10[123]/, "no deliverables table was added to a how-to answer");
  await chat.close();
});

test("two partners: a Benchwise-only question goes to Benchwise", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const result = await say(chat, "How can I get the experiment details?", { consent: "allow", timeout: 180000 });
  assert.equal(result.timedOut, false);
  const found = await links(chat.page);
  assert.ok(found.every((href) => new URL(href).origin === BENCH), "no link points anywhere else");
  assert.doesNotMatch(result.answer, /D-10[123]/, "no deliverables table was added");
  await chat.close();
});

test("two partners: naming a site sends the question only to that site", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const mark = transcriptMark();
  const result = await say(chat, "In Benchwise, how do I create a notebook?", { consent: "allow", timeout: 180000 });
  assert.equal(result.timedOut, false);
  assert.ok(!partners(mark).some((name) => /^labtrack/.test(name)), "LabTrack was never asked");
  await chat.close();
});

test("two partners: Decline keeps the Hub from contacting either site", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const result = await say(chat, "How do I plan a run in LabTrack?", { consent: "decline", timeout: 150000 });
  assert.equal(result.timedOut, false);
  assert.equal(chat.log.requests.filter((line) => /\/bridge\/action-bridge/.test(line)).length, 0, "neither site's action bridge was opened (reading a public caller list on page load is not contacting a site)");
  assert.equal((await links(chat.page)).length, 0);
  await chat.close();
});

test("two partners: a request neither site publishes gives no link and no steps", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const result = await say(chat, "How do I export everything to Excel?", { consent: "allow", timeout: 180000 });
  assert.equal(result.timedOut, false);
  assert.equal((await links(chat.page)).length, 0, "no link for something that does not exist");
  assert.match(result.answer, /no (connected )?(site|procedure)|cannot|can't|does not|doesn't|not publish/i);
  await chat.close();
});

test("two partners: a how-to answer is not padded with the deliverables table", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const result = await say(chat, "How do we get EXP-0398 witnessed?", { consent: "allow", timeout: 180000 });
  assert.equal(result.timedOut, false);
  assert.doesNotMatch(result.answer, /D-10[123]/, "the deliverables table was not added");
  await chat.close();
});

test("two partners: the Hub's own question still comes from the Hub's own data, with no partner called", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, HUB);
  const mark = transcriptMark();
  const result = await say(chat, "What does the consortium still need?");
  assert.equal(result.timedOut, false);
  assert.match(result.answer, /D-101/);
  assert.deepEqual(partners(mark), [], "no partner was contacted");
  await chat.close();
});
