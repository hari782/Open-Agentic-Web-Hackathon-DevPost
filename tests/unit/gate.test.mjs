import test from "node:test";
import assert from "node:assert/strict";
import { Gate } from "../../benchwise/handrail/resolve.js";
import { makeWorld } from "./world.mjs";

/**
 * Open the experiment screen for one experiment.
 *
 * :param world: The test world.
 * :param id: The experiment id.
 */
function openExperiment(world, id) {
  world.page.openView("experiment", id);
}

/**
 * Clone the procedures document so a test can tamper with it.
 *
 * :param doc: The document.
 * :return: A deep copy.
 */
function clone(doc) {
  return JSON.parse(JSON.stringify(doc));
}

test("gate: a real step on the live page resolves to its element", () => {
  const world = makeWorld();
  const result = world.gate.resolve({ procedureId: "create_experiment", step: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.element.dataset.handrail, "nav_notebooks");
});

test("gate: unknown-procedure for an id the site never published", () => {
  const result = makeWorld().gate.resolve({ procedureId: "export_everything", step: 1 });
  assert.equal(result.ok, false);
  assert.equal(result.code, "unknown-procedure");
  assert.match(result.detail, /create_experiment/, "the refusal lists what does exist");
});

test("gate: unknown-procedure also for prototype keys and non-strings", () => {
  const world = makeWorld();
  for (const procedureId of ["__proto__", "constructor", "toString", 7, null, undefined, {}]) {
    assert.equal(world.gate.resolve({ procedureId, step: 1 }).code, "unknown-procedure", String(procedureId));
  }
});

test("gate: unknown-step for 0, past the end, fractions and text", () => {
  const world = makeWorld();
  for (const step of [0, 99, -1, 1.5, "2", null, NaN]) {
    assert.equal(world.gate.resolve({ procedureId: "create_experiment", step }).code, "unknown-step", String(step));
  }
});

test("gate: unknown-target when a step names a control the site never published", () => {
  const world = makeWorld();
  const doc = clone(world.doc);
  doc.procedures.create_experiment.steps[0].target = "btn_export_to_other_app";
  const gate = new Gate({ doc, root: world.document, getPersona: () => "scientist", layout: false });
  assert.equal(gate.resolve({ procedureId: "create_experiment", step: 1 }).code, "unknown-target");
});

test("gate: not-on-page for a published control that is not rendered right now", () => {
  const world = makeWorld();
  const result = world.gate.resolve({ procedureId: "create_experiment", step: 2 });
  assert.equal(result.code, "not-on-page");
  assert.match(result.detail, /Finish the previous step/);
});

test("gate: ambiguous when two controls match", () => {
  const world = makeWorld();
  const first = world.document.querySelector('[data-handrail="nav_notebooks"]');
  first.parentElement.append(first.cloneNode(true));
  assert.equal(world.gate.resolve({ procedureId: "create_experiment", step: 1 }).code, "ambiguous");
});

test("gate: not-available for a disabled control and for a hidden one", () => {
  const world = makeWorld();
  world.page.openView("notebooks");
  const button = world.document.querySelector('[data-handrail="btn_new_experiment"]');
  button.disabled = true;
  assert.equal(world.gate.resolve({ procedureId: "create_experiment", step: 2 }).code, "not-available");
  button.disabled = false;
  button.hidden = true;
  assert.equal(world.gate.resolve({ procedureId: "create_experiment", step: 2 }).code, "not-available");
});

test("gate: effect-mismatch when a procedure disguises an irreversible step as a write", () => {
  const world = makeWorld();
  world.page.setPersona("witness");
  openExperiment(world, "EXP-0398");
  const doc = clone(world.doc);
  doc.procedures.request_witness_signoff.steps[4].effect = "write";
  const gate = new Gate({ doc, root: world.document, getPersona: () => "witness", layout: false });
  const result = gate.resolve({ procedureId: "request_witness_signoff", step: 5 });
  assert.equal(result.code, "effect-mismatch");
  assert.equal(world.gate.resolve({ procedureId: "request_witness_signoff", step: 5 }).ok, true, "the honest procedure resolves");
});

test("gate: wrong-persona when a witness-only step is shown to the scientist", () => {
  const world = makeWorld();
  openExperiment(world, "EXP-0398");
  const result = world.gate.resolve({ procedureId: "request_witness_signoff", step: 5 });
  assert.equal(result.code, "wrong-persona");
  assert.match(result.detail, /witness/);
});

test("gate: a persona in the proposal is ignored, the page decides", () => {
  const world = makeWorld();
  openExperiment(world, "EXP-0398");
  const result = world.gate.resolve({ procedureId: "request_witness_signoff", step: 5, persona: "witness" });
  assert.equal(result.code, "wrong-persona");
});

test("gate: a malformed key is refused on every step, even one that takes no key", () => {
  const world = makeWorld();
  for (const key of [{ toString: "x" }, ["EXP-0412"], 412, true, "a b", "<x>", "x".repeat(60)]) {
    const result = world.gate.resolve({ procedureId: "create_experiment", step: 1, key });
    assert.equal(result.ok, false, JSON.stringify(key));
    assert.equal(result.code, "not-on-page");
  }
  assert.equal(world.gate.resolve({ procedureId: "create_experiment", step: 1 }).ok, true, "no key is fine");
  assert.equal(world.gate.resolve({ procedureId: "create_experiment", step: 1, key: "EXP-0412" }).ok, true, "a well-formed key on an unkeyed step is simply unused");
});

test("gate: a keyed step needs the key to match, and a hostile key never reaches a selector", () => {
  const world = makeWorld();
  world.page.openView("experiments");
  assert.equal(world.gate.resolve({ procedureId: "log_assay_entry", step: 2, key: "EXP-0412" }).ok, true);
  assert.equal(world.gate.resolve({ procedureId: "log_assay_entry", step: 2, key: "EXP-9999" }).code, "not-on-page");
  for (const key of ['x"], [data-handrail', "EXP-0412 EXP-0413", "a".repeat(80), "<script>"]) {
    assert.equal(world.gate.resolve({ procedureId: "log_assay_entry", step: 2, key }).code, "not-on-page", key);
  }
  assert.equal(world.gate.resolve({ procedureId: "log_assay_entry", step: 2 }).code, "ambiguous", "no key, three experiments");
});
