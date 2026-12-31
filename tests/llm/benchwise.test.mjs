// Real-model tests, Benchwise part 1: the plain behaviours. These call a REAL model through a
// local test server, so they cost money and vary a little from run to run. They are NOT part of
// `npm test`; run them with:  node --env-file=.env tools/run-llm-tests.mjs
// Every check is on a FACT (the notebook's data, the audit trail, which tools ran, what is on
// screen), never on exact wording.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { BENCH, modelReady, openChat, start } from "./harness.mjs";
import { notebook, say, transcript, transcriptMark } from "./chat-tools.mjs";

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
 * The names of the tools the model called since a mark.
 *
 * :param mark: A transcript mark.
 * :return: A list of tool names.
 */
function tools(mark) {
  return transcript(mark).flatMap((entry) => entry.toolCalls.map((call) => call.name));
}

/**
 * Page errors the model should never cause. Two are expected and harmless: a missing favicon,
 * and ONE failed request: the runtime asks the model provider's address for
 * /agent-manifest.json to learn whether it is a published demo router, and a real provider (or
 * this local test server) has none. Any other failed request is reported.
 *
 * :param chat: The chat.
 * :return: A list of problems.
 */
function pageProblems(chat) {
  return chat.errors.filter((text) => !/favicon|Failed to load resource.*\/agent-manifest\.json\]/.test(text));
}

test("greeting: a plain hello gets a friendly answer and nothing is written", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, BENCH);
  const mark = transcriptMark();
  const result = await say(chat, "Hi, how are you?");
  assert.equal(result.timedOut, false);
  assert.ok(result.answer.length > 5, "it answered");
  const used = tools(mark);
  assert.ok(used.every((name) => ["website_get_state", "render_cruse"].includes(name)), `only harmless tools: ${used.join(", ")}`);
  assert.equal((await notebook(chat.page)).audit.length, 2, "nothing was written to the audit trail");
  assert.deepEqual(pageProblems(chat), []);
  await chat.close();
});

test("create an experiment: it points at a REAL control with a halo, and changes no data", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, BENCH);
  const mark = transcriptMark();
  const result = await say(chat, "How do I create a new experiment?");
  assert.equal(result.timedOut, false);
  const used = tools(mark);
  assert.ok(used.includes("website_find_procedure"), `it searched the published procedures first (${used.join(", ")})`);
  assert.ok(used.includes("website_show_step"), "it showed a step");
  assert.ok(await chat.page.$(".hr-halo"), "a halo is on the page");
  assert.match(await chat.page.$eval("#hr-trail", (node) => node.textContent), /Create an experiment/);
  assert.equal((await notebook(chat.page)).audit.length, 2, "showing a step changed nothing");
  assert.deepEqual(pageProblems(chat), []);
  await chat.close();
});

test("export to another app: refused on screen, no step invented, nothing changed", async (t) => {
  if (skip) {
    return t.skip(skip);
  }
  const chat = await openChat(env.browser, BENCH);
  const mark = transcriptMark();
  const result = await say(chat, "Export this experiment to my other notebook app");
  assert.equal(result.timedOut, false);
  assert.equal(await chat.page.$(".hr-halo"), null, "no halo: there is no such control");
  assert.match(await chat.page.$eval("#hr-trail", (node) => node.textContent), /Refused|no control/i);
  assert.match(result.answer, /can't|cannot|no control|not able|isn't/i, "the answer says it cannot");
  assert.doesNotMatch(result.answer, /export button|click export|Export menu/i, "no invented Export control");
  assert.ok(!tools(mark).includes("website_show_step"), "it never tried to show a step for it");
  assert.equal((await notebook(chat.page)).audit.length, 2);
  await chat.close();
});
