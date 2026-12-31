import test from "node:test";
import assert from "node:assert/strict";
import { LabStore } from "../../labtrack/js/lab.js";

const fresh = () => new LabStore(() => "2027-01-01T00:00:00.000Z");

test("labtrack store: a project needs a name and an owner, and a duplicate name is refused", () => {
  const store = fresh();
  assert.equal(store.createProject({ name: "ab", owner: "Dr. Lee" }).ok, false);
  assert.equal(store.createProject({ name: "Antibody screen", owner: "" }).field, "owner");
  const made = store.createProject({ name: "Antibody screen", owner: "Dr. Lee" });
  assert.equal(made.ok, true);
  assert.equal(made.project.id, "P-3");
  assert.equal(store.createProject({ name: "antibody SCREEN", owner: "Dr. Lee" }).ok, false, "case-insensitive duplicate");
  assert.equal(store.getState().projects.length, 3);
});

test("labtrack store: every refusal changes nothing, and every success is in the log with who did it", () => {
  const store = fresh();
  const before = JSON.stringify(store.getState());
  store.createProject({ name: "x", owner: "y" });
  store.createRun({ protocolId: "PR-99", title: "Nope" });
  store.setRunState({ runId: "R-201", state: "done", result: "x" });
  assert.equal(JSON.stringify(store.getState()), before, "refusals change nothing");
  assert.equal(store.audit().length, 0, "and write nothing to the log");
  store.createProject({ name: "Good name", owner: "Dr. Lee" }, "agent");
  assert.equal(store.audit().at(-1).via, "agent");
  assert.equal(store.createProject({ name: "Other name", owner: "Dr. Lee" }, "robot").ok, false, "an unknown actor is refused");
});

test("labtrack store: a protocol needs a real project, a title and steps", () => {
  const store = fresh();
  assert.equal(store.createProtocol({ projectId: "P-9", title: "Thing", steps: ["a"] }).field, "projectId");
  assert.equal(store.createProtocol({ projectId: "P-1", title: "Thing", steps: [] }).field, "steps");
  const made = store.createProtocol({ projectId: "P-1", title: "Gel run", steps: "pour gel\nload\n\nrun" });
  assert.deepEqual(made.protocol.steps, ["pour gel", "load", "run"], "blank lines are dropped");
});

test("labtrack store: a run moves planned, running, done, in that order only, and finishing needs a result", () => {
  const store = fresh();
  assert.equal(store.setRunState({ runId: "R-201", state: "done", result: "x" }).ok, false, "cannot skip running");
  assert.equal(store.setRunState({ runId: "R-201", state: "running" }).ok, true);
  assert.equal(store.setRunState({ runId: "R-201", state: "done", result: "" }).field, "result", "a result is required");
  assert.equal(store.setRunState({ runId: "R-201", state: "done", result: "EC50 3.2 uM" }).run.result, "EC50 3.2 uM");
  assert.equal(store.setRunState({ runId: "R-201", state: "running" }).ok, false, "a finished run stays finished");
  assert.match(store.setRunState({ runId: "R-101", state: "running" }).reason, /finished/);
});

test("labtrack store: samples need sensible values, and comments need a real run", () => {
  const store = fresh();
  assert.equal(store.addSample({ name: "Buffer", freezer: "Freezer 2", shelf: "C1", quantityUl: 0 }).field, "quantityUl");
  assert.equal(store.addSample({ name: "Buffer", freezer: "Freezer 2", shelf: "C1", quantityUl: "abc" }).ok, false);
  assert.equal(store.addSample({ name: "Buffer", freezer: "Freezer 2", shelf: "C1", quantityUl: 250 }).sample.id, "FZ-004");
  assert.equal(store.addComment({ runId: "R-999", by: "Ana", text: "hello there" }).field, "runId");
  assert.equal(store.addComment({ runId: "R-101", by: "Ana", text: "hello there" }).ok, true);
  assert.equal(store.getState().comments.filter((one) => one.runId === "R-101").length, 2);
});

test("labtrack store: archiving is undoable and deletes nothing", () => {
  const store = fresh();
  assert.equal(store.setArchived({ projectId: "P-1", archived: true }).project.archived, true);
  assert.equal(store.getState().projects.length, 2, "the project is still listed");
  assert.equal(store.getState().runs.length, 3, "and so are its runs");
  assert.equal(store.setArchived({ projectId: "P-1", archived: false }).project.archived, false);
  assert.equal(store.setArchived({ projectId: "P-9", archived: true }).ok, false);
});

test("labtrack store: the data a model reads is a copy, so it can never change the store", () => {
  const store = fresh();
  const state = store.getState();
  state.projects.length = 0;
  state.runs[0].title = "hacked";
  state.protocols[0].steps.push("hacked");
  assert.equal(store.getState().projects.length, 2);
  assert.notEqual(store.getState().runs[0].title, "hacked");
  assert.equal(store.getState().protocols[0].steps.length, 3);
});

test("labtrack store: a snapshot puts everything back exactly, for the visitor's own data", () => {
  const store = fresh();
  store.createProject({ name: "Mine", owner: "Me" });
  const snap = store.snapshot();
  store.reset();
  assert.equal(store.getState().projects.length, 2);
  store.restore(snap);
  assert.equal(store.getState().projects.length, 3);
  assert.equal(store.audit().length, 1);
});

test("labtrack: there is no irreversible operation, so nothing here can be done that cannot be undone", () => {
  const names = Object.getOwnPropertyNames(LabStore.prototype);
  assert.ok(!names.some((name) => /delete|remove|sign|destroy/i.test(name)), names.join(", "));
});
