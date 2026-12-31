import test from "node:test";
import assert from "node:assert/strict";
import { NotebookStore } from "../../benchwise/js/notebook.js";

const FIXED = () => "2027-01-01T00:00:00.000Z";

/**
 * Make a fresh store with a fixed clock.
 *
 * :return: A NotebookStore.
 */
function fresh() {
  return new NotebookStore(FIXED);
}

test("requestWitness needs the scientist and at least one entry", () => {
  const store = fresh();
  store.createExperiment({ notebookId: "nb-assay", title: "Empty experiment" });
  assert.equal(store.requestWitness({ experimentId: "EXP-0414" }).ok, false, "no entries");
  assert.equal(store.requestWitness({ experimentId: "EXP-0412" }).ok, true);
  assert.equal(store.requestWitness({ experimentId: "EXP-0412" }).ok, false, "already waiting");
  store.setPersona("witness");
  assert.equal(store.requestWitness({ experimentId: "EXP-0413" }).ok, false, "witness cannot request");
});

test("sign-off needs the witness persona from page state", () => {
  const store = fresh();
  const result = store.witnessSignOff({ experimentId: "EXP-0398", expectedVersion: 5 });
  assert.equal(result.ok, false);
  assert.match(result.reason, /Witness/);
  assert.equal(store.experiment("EXP-0398").status, "awaiting_witness");
});

test("sign-off refuses a stale or wrong expectedVersion and changes nothing", () => {
  const store = fresh();
  store.setPersona("witness");
  const before = JSON.stringify(store.getState().experiments);
  for (const version of [4, 6, 0, 99, "5", 5.5, null]) {
    const result = store.witnessSignOff({ experimentId: "EXP-0398", expectedVersion: version });
    assert.equal(result.ok, false, `version ${version}`);
  }
  assert.equal(JSON.stringify(store.getState().experiments), before);
});

test("sign-off works once, records who did it, and cannot be repeated", () => {
  const store = fresh();
  store.setPersona("witness");
  const result = store.witnessSignOff({ experimentId: "EXP-0398", expectedVersion: 5 }, "person");
  assert.equal(result.ok, true);
  assert.equal(result.receipt.status, "signed");
  assert.equal(store.experiment("EXP-0398").version, 6);
  assert.equal(store.witnessSignOff({ experimentId: "EXP-0398", expectedVersion: 6 }).ok, false);
  assert.equal(store.saveEntry({ experimentId: "EXP-0398", plate: 1, readout: 1 }).ok, false, "signed is locked");
  assert.equal(store.audit().at(-1).action, "witness.signoff");
});

test("no operation takes a persona argument: a passed persona is ignored", () => {
  const store = fresh();
  const result = store.witnessSignOff({ experimentId: "EXP-0398", expectedVersion: 5, persona: "witness" });
  assert.equal(result.ok, false, "a persona field in the args must not unlock the sign-off");
  assert.equal(store.setPersona("admin").ok, false);
  assert.equal(store.getState().persona, "scientist");
});

test("reset restores the demo data and the scientist", () => {
  const store = fresh();
  store.setPersona("witness");
  store.witnessSignOff({ experimentId: "EXP-0398", expectedVersion: 5 });
  store.reset();
  const state = store.getState();
  assert.equal(state.persona, "scientist");
  assert.equal(state.experiments.find((e) => e.id === "EXP-0398").status, "awaiting_witness");
});
