import test from "node:test";
import assert from "node:assert/strict";
import { ProcedureSearch } from "../../benchwise/handrail/search.js";
import { ShortcutRunner } from "../../benchwise/handrail/shortcut.js";
import { makeWorld, loadProcedures } from "./world.mjs";

const doc = loadProcedures();
const first = (ask) => (ProcedureSearch.unsupportedTerm(doc, ask) ? null : ProcedureSearch.rank(doc, ask, 1)[0]?.id ?? null);

test("benchwise: 'how do I create a notebook' now reaches its own procedure, not the experiment one", () => {
  assert.equal(first("How to create a notebook ?"), "create_notebook");
  assert.equal(first("create a new notebook"), "create_notebook");
  assert.equal(first("How do I create a new experiment?"), "create_experiment");
  assert.equal(first("show me the plates"), "view_plates");
});

test("benchwise: a request that only shares one word with a procedure is NOT matched to it", () => {
  for (const ask of ["Export this experiment", "rename my notebook", "I want a new project", "make me a sandwich"]) {
    assert.equal(first(ask), null, ask);
  }
  assert.equal(ProcedureSearch.MIN_SCORE, 2);
});

test("benchwise: the notebook walkthrough's controls are all on the live page when the form is open", () => {
  const world = makeWorld();
  world.page.openView("notebooks");
  world.page.togglePanel("new-notebook");
  for (const [index, step] of doc.procedures.create_notebook.steps.entries()) {
    const answer = world.gate.resolve({ procedureId: "create_notebook", step: index + 1 });
    assert.equal(answer.ok, true, `step ${index + 1} (${step.target}): ${answer.detail || ""}`);
  }
});

test("shortcut: 'New notebook' opens the form and nothing else, so nothing is typed or saved", () => {
  const world = makeWorld();
  const before = JSON.stringify(world.page.getState().notebooks);
  const result = ShortcutRunner.run(world.page, ["nav.notebooks", "notebook.new"], doc.intents);
  assert.deepEqual(result, { ok: true, ran: 2 });
  assert.equal(world.page.getState().openPanel, "new-notebook");
  assert.equal(JSON.stringify(world.page.getState().notebooks), before, "no notebook was created");
  assert.deepEqual(world.page.ui.draft, {}, "nothing was typed");
});

test("shortcut: the Plates step opens the Plates screen", () => {
  const world = makeWorld();
  assert.deepEqual(ShortcutRunner.run(world.page, ["nav.plates"], doc.intents), { ok: true, ran: 1 });
  assert.equal(world.page.getState().screen, "plates");
});
