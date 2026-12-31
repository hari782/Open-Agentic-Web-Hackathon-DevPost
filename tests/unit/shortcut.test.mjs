import test from "node:test";
import assert from "node:assert/strict";
import { ShortcutRunner } from "../../benchwise/handrail/shortcut.js";
import { makeWorld } from "./world.mjs";

const INTENTS = {
  "nav.notebooks": { target: "nav_notebooks", effect: "ui" },
  "experiment.new": { target: "btn_new_experiment", effect: "ui" },
  "witness.request": { target: "btn_request_witness", effect: "write" },
  "sign.now": { target: "btn_sign_off", effect: "irreversible" },
};

test("shortcut: runs published steps through the page's own methods and lands where a person would", () => {
  const world = makeWorld();
  const result = ShortcutRunner.run(world.page, ["nav.notebooks", "experiment.new"], INTENTS);
  assert.deepEqual(result, { ok: true, ran: 2 });
  const state = world.page.getState();
  assert.equal(state.screen, "notebooks");
  assert.equal(state.openPanel, "new-experiment");
});

test("shortcut: an irreversible step is never run, and the shortcut stops there", () => {
  const world = makeWorld();
  const before = JSON.stringify(world.page.getState().experiments);
  const result = ShortcutRunner.run(world.page, ["nav.notebooks", "sign.now"], INTENTS);
  assert.equal(result.ok, false);
  assert.equal(result.stoppedAt, "sign.now");
  assert.equal(result.ran, 1);
  assert.match(result.reason, /cannot be undone/);
  assert.equal(JSON.stringify(world.page.getState().experiments), before);
});

test("shortcut: a step with no handler stops the shortcut instead of being skipped", () => {
  const world = makeWorld();
  const result = ShortcutRunner.run(world.page, ["nav.notebooks", "witness.request", "experiment.new"], INTENTS);
  assert.equal(result.ok, false);
  assert.equal(result.stoppedAt, "witness.request");
  assert.equal(result.ran, 1);
});

test("shortcut: an unpublished or prototype-key step is refused", () => {
  const world = makeWorld();
  for (const name of ["delete.everything", "__proto__", "constructor", "toString"]) {
    const result = ShortcutRunner.run(world.page, [name], INTENTS);
    assert.equal(result.ok, false, name);
    assert.equal(result.ran, 0);
  }
});

test("shortcut: a step that cannot work yet is reported, not faked", () => {
  const world = makeWorld();
  const intents = { ...INTENTS, "entry.log": { target: "btn_log_entry", effect: "ui" } };
  const result = ShortcutRunner.run(world.page, ["entry.log"], intents);
  assert.equal(result.ok, false);
  assert.match(result.reason, /Open an experiment first/);
});

test("shortcut: the shipped intents map has no irreversible step, so a learned path can never sign", async () => {
  const { loadProcedures } = await import("./world.mjs");
  const doc = loadProcedures();
  for (const [name, intent] of Object.entries(doc.intents)) {
    assert.notEqual(intent.effect, "irreversible", name);
    assert.ok(Object.hasOwn(doc.targets, intent.target), `${name} names a published target`);
  }
});
