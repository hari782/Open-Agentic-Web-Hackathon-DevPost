import test from "node:test";
import assert from "node:assert/strict";
import { HubAsk } from "../../consortium-hub/js/hub-ask.js";

const BENCH = { origin: "http://127.0.0.1:8080", name: "Benchwise", status: "connected", canGuide: true, note: "" };
const LAB = { origin: "http://[::1]:8082", name: "LabTrack", status: "connected", canGuide: true, note: "" };
const make = (sites, bridge) => new HubAsk({ connections: { sites }, bridge });

test("ask: a question is cleaned and cut before anything is sent", () => {
  assert.equal(HubAsk.clean("  hi ").ok, false);
  assert.equal(HubAsk.clean("   ").ok, false);
  const long = HubAsk.clean(`How do I ${"x".repeat(500)}`);
  assert.equal(long.question.length, 200);
  assert.equal(HubAsk.clean("How   do I\n create   a notebook?").question, "How do I create a notebook?");
});

test("ask: routing never contacts anyone, and refuses honestly when nothing can help", () => {
  const calls = [];
  const ask = make([BENCH, LAB], async (...args) => { calls.push(args); });
  assert.equal(ask.route("x question", null).ask.length, 2);
  assert.equal(ask.route("in LabTrack please", null).site.name, "LabTrack");
  assert.match(make([], async () => {}).route("a question", null).refuse, /No site is connected/);
  const plain = { ...BENCH, canGuide: false, note: "no procedures" };
  assert.match(make([plain], async () => {}).route("a question", null).refuse, /No connected site can answer questions from this Hub/);
  assert.match(make([plain], async () => {}).route("a question about Benchwise", null).refuse, /Benchwise is connected, but it cannot answer questions from this Hub/);
  assert.equal(calls.length, 0, "routing sends nothing");
});

test("ask: the consent card shows exactly where and what, and no more", () => {
  const card = make([BENCH], async () => {}).consentFor(BENCH, "How do I create a notebook?");
  assert.equal(card.where, BENCH.origin);
  assert.equal(card.sends, "How do I create a notebook?");
  assert.match(card.neverSends, /no keys, no data from this page/);
});

test("ask: the link is built here from the procedure id, and a link the site sends back is never used", async () => {
  const hostile = { found: true, procedureId: "create_project", title: "T", steps: ["a"], link: "https://evil.example/#handrail=create_project&key=P-1" };
  const result = await make([LAB], async () => hostile).send(LAB, "How do I create a project?");
  assert.equal(result.kind, "answer");
  assert.equal(result.link, `${LAB.origin}/index.html#handrail=create_project`);
  assert.doesNotMatch(JSON.stringify(result), /evil\.example/);
});

test("ask: a key goes into the link only if the visitor typed it, never because a site named one", async () => {
  const answer = { found: true, procedureId: "plan_run", title: "T", steps: [], link: `${LAB.origin}/index.html#handrail=plan_run&key=P-9` };
  assert.equal((await make([LAB], async () => answer).send(LAB, "plan a run in P-9")).key, "P-9");
  assert.equal((await make([LAB], async () => answer).send(LAB, "plan a run")).key, null);
  assert.equal(HubAsk.keyFrom("x P-9", { link: `${LAB.origin}/#handrail=a&key=<script>` }), null);
});

test("ask: a bad id, a refusal, a site that is down, and odd answers all give no link", async () => {
  for (const answer of [{ found: true, procedureId: "x y z", steps: [] }, { found: true, procedureId: "../../etc", steps: [] }, { found: false, reason: "no", canDo: ["A", "B"] }, null, "text", 7, {}]) {
    const result = await make([LAB], async () => answer).send(LAB, "do a thing");
    assert.notEqual(result.kind, "answer", JSON.stringify(answer));
    assert.ok(!result.link);
  }
  const down = await make([LAB], async () => { throw new Error("Action bridge unavailable"); }).send(LAB, "do a thing");
  assert.equal(down.kind, "error");
  assert.match(down.reason, /nothing was invented/);
  const none = await make([LAB], async () => ({ found: false, canDo: ["Create a project", 5, null] })).send(LAB, "do a thing");
  assert.deepEqual(none.canDo, ["Create a project", "5", "null"], "what a site says it can do is text only, and shortened");
});

test("ask: a hostile site cannot make the answer longer than the Hub chooses to show", async () => {
  const big = { found: true, procedureId: "create_project", title: "T".repeat(900), steps: Array.from({ length: 80 }, () => "S".repeat(900)) };
  const result = await make([LAB], async () => big).send(LAB, "create a project");
  assert.equal(result.title.length, 80);
  assert.equal(result.steps.length, 12);
  assert.ok(result.steps.every((step) => step.length <= 160));
});
