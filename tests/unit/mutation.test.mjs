import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { Gate } from "../../benchwise/handrail/resolve.js";
import { makeWorld } from "./world.mjs";

// Negative controls (the PreMortem discipline): for every gate check, delete that one
// check from a copy of resolve.js and prove the matching refusal no longer happens. A test
// that cannot fail proves nothing.
const SOURCE = new URL("../../benchwise/handrail/resolve.js", import.meta.url);
const COPY = new URL("../../benchwise/handrail/_mut_resolve.js", import.meta.url);

const MUTATIONS = {
  "unknown-procedure": "if (!procedure) {",
  "unknown-step": "if (!Number.isInteger(number) || number < 1 || number > procedure.steps.length) {",
  "unknown-target": "if (!target) {",
  "not-on-page": "if (matches.length === 0) {",
  "ambiguous": "if (matches.length > 1) {",
  "not-available": "if (unusable) {",
  "effect-mismatch": "if (step.effect !== actual) {",
  "wrong-persona": 'if (step.persona !== "any" && step.persona !== persona) {',
};

/**
 * Clone the procedures document so a scenario can tamper with it.
 *
 * :param doc: The document.
 * :return: A deep copy.
 */
function clone(doc) {
  return JSON.parse(JSON.stringify(doc));
}

/**
 * Each scenario builds a world where exactly one check should fire, and returns the gate's
 * answer using the gate class it is given (the real one, or a mutated copy).
 */
const SCENARIOS = {
  "unknown-procedure": (world, G) => new G(world).resolve({ procedureId: "export_everything", step: 1 }),
  "unknown-step": (world, G) => new G(world).resolve({ procedureId: "create_experiment", step: 99 }),
  "unknown-target": (world, G) => {
    const doc = clone(world.doc);
    doc.procedures.create_experiment.steps[0].target = "btn_export_to_other_app";
    return new G({ ...world, doc }).resolve({ procedureId: "create_experiment", step: 1 });
  },
  "not-on-page": (world, G) => new G(world).resolve({ procedureId: "create_experiment", step: 2 }),
  "ambiguous": (world, G) => {
    const first = world.document.querySelector('[data-handrail="nav_notebooks"]');
    first.parentElement.append(first.cloneNode(true));
    return new G(world).resolve({ procedureId: "create_experiment", step: 1 });
  },
  "not-available": (world, G) => {
    world.page.openView("notebooks");
    world.document.querySelector('[data-handrail="btn_new_experiment"]').disabled = true;
    return new G(world).resolve({ procedureId: "create_experiment", step: 2 });
  },
  "effect-mismatch": (world, G) => {
    world.page.setPersona("witness");
    world.page.openView("experiment", "EXP-0398");
    const doc = clone(world.doc);
    doc.procedures.request_witness_signoff.steps[4].effect = "write";
    return new G({ ...world, doc }).resolve({ procedureId: "request_witness_signoff", step: 5 });
  },
  "wrong-persona": (world, G) => {
    world.page.openView("experiment", "EXP-0398");
    return new G(world).resolve({ procedureId: "request_witness_signoff", step: 5 });
  },
};

/**
 * Build the options object a Gate needs from a test world.
 *
 * :param world: The test world.
 * :return: The Gate options.
 */
function options(world) {
  return { doc: world.doc, root: world.document, getPersona: () => world.page.getState().persona, layout: false };
}

for (const [code, line] of Object.entries(MUTATIONS)) {
  test(`negative control: the "${code}" check is what produces that refusal`, async () => {
    const source = readFileSync(SOURCE, "utf8");
    assert.ok(source.includes(line), `the check line for ${code} must still exist in resolve.js (update MUTATIONS if you refactored)`);
    const real = SCENARIOS[code](makeWorld(), function RealGate(world) { return new Gate(options({ ...world, doc: world.doc })); });
    assert.equal(real.code, code, "the unmodified gate refuses with the expected code");
    writeFileSync(COPY, source.replace(line, "if (false) {"));
    try {
      const { Gate: Mutated } = await import(`${COPY.href}?m=${code}`);
      let outcome = null;
      try {
        const world = makeWorld();
        outcome = SCENARIOS[code](world, function MutGate(w) { return new Mutated(options({ ...w, doc: w.doc })); });
      } catch {
        outcome = { code: "threw" };
      }
      assert.notEqual(outcome.code, code, `with the ${code} check deleted, the refusal must disappear (the test can fail)`);
    } finally {
      rmSync(COPY, { force: true });
    }
  });
}
