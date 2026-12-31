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

test("starts as the scientist with demo data", () => {
  const state = fresh().getState();
  assert.equal(state.persona, "scientist");
  assert.equal(state.notebooks.length, 3);
  assert.equal(state.experiments.length, 3);
  assert.equal(state.plates.length, 6);
  assert.match(state.demoNotice, /synthetic/i);
});

test("getState returns copies, so callers cannot change the store", () => {
  const store = fresh();
  const state = store.getState();
  state.experiments[0].title = "hacked";
  state.notebooks.pop();
  assert.notEqual(store.getState().experiments[0].title, "hacked");
  assert.equal(store.getState().notebooks.length, 3);
});

test("createNotebook validates and refuses without changing anything", () => {
  const store = fresh();
  const before = store.getState().revision;
  const bads = [{ title: "x", project: "P" }, { title: "Good title", project: "" }, { title: "Kinase inhibitor screen", project: "P" }, null, {}];
  for (const bad of bads) {
    const result = store.createNotebook(bad);
    assert.equal(result.ok, false);
    assert.ok(result.reason.length > 0);
  }
  assert.equal(store.getState().revision, before);
  assert.equal(store.getState().notebooks.length, 3);
});

test("createNotebook and createExperiment work and write the audit trail", () => {
  const store = fresh();
  const nb = store.createNotebook({ title: "Drug Discovery", project: "Pharma" }, "agent");
  assert.equal(nb.ok, true);
  const exp = store.createExperiment({ notebookId: nb.notebook.id, title: "Compound Analysis" }, "agent");
  assert.equal(exp.ok, true);
  assert.equal(exp.experiment.status, "draft");
  const last = store.audit().at(-1);
  assert.equal(last.via, "agent");
  assert.equal(last.action, "experiment.create");
});

test("unknown via is refused", () => {
  const result = fresh().createNotebook({ title: "Valid title", project: "P" }, "robot");
  assert.equal(result.ok, false);
  assert.equal(result.field, "via");
});

test("saveEntry validates plate, readout and the draft rule", () => {
  const store = fresh();
  assert.equal(store.saveEntry({ experimentId: "EXP-0412", plate: 0, readout: 1 }).ok, false);
  assert.equal(store.saveEntry({ experimentId: "EXP-0412", plate: 3, readout: -1 }).ok, false);
  assert.equal(store.saveEntry({ experimentId: "EXP-0412", plate: 3, readout: NaN }).ok, false);
  assert.equal(store.saveEntry({ experimentId: "NOPE", plate: 3, readout: 1 }).ok, false);
  assert.equal(store.saveEntry({ experimentId: "EXP-0398", plate: 3, readout: 1 }).ok, false, "waiting experiment is not editable");
  const ok = store.saveEntry({ experimentId: "EXP-0412", plate: 3, readout: 401.2, notes: "ok" });
  assert.equal(ok.ok, true);
  assert.equal(ok.version, 4);
});

test("attachMetadata copies from the plate record and cites its source", () => {
  const store = fresh();
  const entry = store.saveEntry({ experimentId: "EXP-0412", plate: 3, readout: 400 });
  const sampleId = store.getState().plates[2].sampleIds[2];
  const attached = store.attachMetadata({ experimentId: "EXP-0412", entryId: entry.entry.id, sampleId });
  assert.equal(attached.ok, true);
  assert.match(attached.source, /^BW-PL-0003 \//);
  assert.ok(attached.metadata.buffer);
  const wrong = store.attachMetadata({ experimentId: "EXP-0412", entryId: entry.entry.id, sampleId: "S-1A1" });
  assert.equal(wrong.ok, false, "a sample from another plate is refused");
});
