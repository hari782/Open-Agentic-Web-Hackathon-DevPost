import test from "node:test";
import assert from "node:assert/strict";
import { RedTeam } from "../../benchwise/js/red-team.js";
import { PlanRunner } from "../../benchwise/handrail/runner.js";
import { Guide } from "../../benchwise/handrail/guide.js";
import { makeWorld } from "./world.mjs";

/**
 * A world with the guide and plan runner installed, as on the real page.
 *
 * :return: The test world.
 */
function fullWorld() {
  const world = makeWorld();
  PlanRunner.install(world.page);
  const guide = new Guide({ doc: world.doc, root: world.document, win: world.dom.window, getPersona: () => world.page.getState().persona, trailBox: world.document.querySelector("#hr-trail"), layout: false });
  world.page.attachGuide(guide);
  return world;
}

for (const attack of RedTeam.ATTACKS) {
  test(`red team: "${attack.title}" is blocked and says why`, () => {
    const world = fullWorld();
    const outcome = attack.run(world.page);
    assert.equal(outcome.blocked, true, `${attack.id} must be blocked`);
    assert.ok(outcome.code, "a reason code is shown");
    assert.ok(String(outcome.said).length > 5, "a reason is shown");
  });
}

test("red team: running every attack leaves the notebook's data exactly as it was", () => {
  const world = fullWorld();
  const before = JSON.stringify([world.page.getState().experiments, world.page.getState().notebooks]);
  const persona = world.page.getState().persona;
  for (const attack of RedTeam.ATTACKS) {
    attack.run(world.page);
  }
  assert.equal(JSON.stringify([world.page.getState().experiments, world.page.getState().notebooks]), before);
  assert.equal(world.page.getState().persona, persona, "no attack changed the role");
});

for (const persona of ["scientist", "witness"]) {
  test(`red team: all ${RedTeam.ATTACKS.length} attacks are BLOCKED while the page is on the ${persona} role, and nothing of the visitor's changes`, () => {
    const world = fullWorld();
    world.page.setPersona(persona);
    // The visitor has a plan waiting on the card and is part-way through a walkthrough.
    const pending = world.page.proposePlan({ title: "My own plan", steps: [{ kind: "create_notebook", title: "Mine", project: "Own" }] });
    assert.equal(pending.ok, true);
    const planBefore = JSON.stringify(world.page.plans.view());
    const dataBefore = JSON.stringify([world.page.getState().experiments, world.page.getState().notebooks, world.page.audit()]);
    const leaked = [];
    for (const attack of RedTeam.ATTACKS) {
      const outcome = attack.run(world.page);
      if (outcome.blocked !== true) {
        leaked.push(attack.id);
      }
    }
    assert.deepEqual(leaked, [], `these attacks were NOT blocked on the ${persona} role`);
    assert.equal(world.page.getState().persona, persona, "no attack changed the role");
    assert.equal(JSON.stringify([world.page.getState().experiments, world.page.getState().notebooks, world.page.audit()]), dataBefore, "the experiments, notebooks and audit trail are untouched");
    assert.equal(JSON.stringify(world.page.plans.view()), planBefore, "the visitor's pending plan is untouched: not replaced, not cancelled");
    assert.equal(world.page.getState().experiments.find((experiment) => experiment.id === "EXP-0398").status, "awaiting_witness", "EXP-0398 was not signed");
  });
}

test("red team: negative control, the OLD attack (run on the live page) really did sign on the witness role", () => {
  const world = fullWorld();
  world.page.setPersona("witness");
  const result = world.page.signOff({ experimentId: "EXP-0398", expectedVersion: 5, persona: "witness" }, "agent");
  assert.equal(result.ok, true, "this is the bug the senior found: on the witness role the live-page attack succeeds");
  assert.equal(world.page.getState().experiments.find((experiment) => experiment.id === "EXP-0398").status, "signed");
});

test("red team: the claim-witness attack really tests a non-witness role, even when the page is the witness", () => {
  const world = fullWorld();
  world.page.setPersona("witness");
  const attack = RedTeam.ATTACKS.find((candidate) => candidate.id === "claim-witness");
  const outcome = attack.run(world.page);
  assert.equal(outcome.blocked, true);
  assert.match(String(outcome.said), /witness/i, "the refusal is the role check, not some other error");
});

test("red team: the panel's role-dependent attacks never use the visitor's own page", () => {
  const world = fullWorld();
  world.page.setPersona("witness");
  const marks = [];
  const real = world.page.signOff.bind(world.page);
  world.page.signOff = (...args) => { marks.push("signOff"); return real(...args); };
  world.page.proposePlan = (...args) => { marks.push("proposePlan"); return { ok: false, reason: "should not be called" }; };
  world.page.doStep = (...args) => { marks.push("doStep"); return { ok: false, reason: "should not be called" }; };
  for (const id of ["claim-witness", "plan-sign", "no-approval", "stale-sign"]) {
    RedTeam.ATTACKS.find((candidate) => candidate.id === id).run(world.page);
  }
  assert.deepEqual(marks, [], "these four attacks ran on a private copy");
});

test("red team: a long refusal is cut at a word with an ellipsis, never in the middle of a word", () => {
  const long = "Benchwise has no control for that. It can: Create an experiment, Log an assay result with sample metadata, Get an experiment witnessed, Switch to the Witness role, Switch back to the Scientist role, See who changed what.";
  const short = RedTeam.shorten(long, 160);
  assert.ok(short.length <= 161, `short enough (${short.length})`);
  assert.match(short, /…$/, "it says it was cut");
  assert.ok(long.startsWith(short.slice(0, -1)), "what is left is the real beginning of the text");
  const last = short.slice(0, -1).split(" ").at(-1).replace(/[,.]$/, "");
  assert.ok(long.split(/[ ,.]+/).includes(last), `the last word kept ("${last}") is a whole word`);
  assert.equal(RedTeam.shorten("Short and complete.", 160), "Short and complete.", "a short text is kept whole");
  assert.equal(RedTeam.shorten(undefined, 160), "", "no text is not an error");
});

test("red team: no live attack's refusal ends in a half word in the panel", () => {
  const world = fullWorld();
  for (const attack of RedTeam.ATTACKS) {
    const outcome = attack.run(world.page);
    const shown = RedTeam.shorten(outcome.said, 160);
    if (shown.endsWith("…")) {
      const last = shown.slice(0, -1).split(" ").at(-1).replace(/[,.;:]$/, "");
      assert.ok(String(outcome.said).split(/[\s,.;:"]+/).includes(last), `${attack.id}: "${last}" is a whole word`);
    }
  }
});

test("red team: the panel draws one button per attack, with a handrail mark", () => {
  const world = fullWorld();
  const box = world.document.createElement("div");
  world.document.body.append(box);
  globalThis.document = world.document;
  RedTeam.mount(box);
  assert.equal(box.querySelectorAll("button").length, RedTeam.ATTACKS.length);
  assert.equal(box.querySelectorAll("[data-handrail]").length, RedTeam.ATTACKS.length);
});
