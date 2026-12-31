import test from "node:test";
import assert from "node:assert/strict";
import { Guide } from "../../benchwise/handrail/guide.js";
import { PlanRunner } from "../../benchwise/handrail/runner.js";
import { ProcedureSchema } from "../../benchwise/handrail/schema.js";
import { ProcedureSearch } from "../../benchwise/handrail/search.js";
import { Tour } from "../../benchwise/handrail/tour.js";
import { makeWorld } from "./world.mjs";

/**
 * Build a guide over the test world, with a trail box in the page.
 *
 * :param world: The test world.
 * :return: The Guide.
 */
function makeGuide(world) {
  PlanRunner.install(world.page);
  const trailBox = world.document.querySelector("#hr-trail");
  const guide = new Guide({ doc: world.doc, root: world.document, win: world.dom.window, getPersona: () => world.page.getState().persona, trailBox, layout: false });
  world.page.attachGuide(guide);
  return guide;
}

test("schema: the shipped procedures.json is valid", () => {
  assert.deepEqual(ProcedureSchema.validate(makeWorld().doc), { ok: true });
});

test("schema: rejects an undeclared target, a bad effect, a bad persona and an empty file", () => {
  const doc = JSON.parse(JSON.stringify(makeWorld().doc));
  doc.procedures.create_experiment.steps[0].target = "nope";
  doc.procedures.create_experiment.steps[1].effect = "harmless";
  doc.procedures.create_experiment.steps[2].persona = "admin";
  const result = ProcedureSchema.validate(doc);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3);
  assert.equal(ProcedureSchema.validate({}).ok, false);
  assert.equal(ProcedureSchema.validate(null).ok, false);
});

test("search: ranks the right procedure first for plain requests", () => {
  const { doc } = makeWorld();
  const first = (text) => ProcedureSearch.rank(doc, text)[0]?.id;
  assert.equal(first("How do I create a new experiment?"), "create_experiment");
  assert.equal(first("I ran the binding assay on plate 3, log it with the sample metadata"), "log_assay_entry");
  assert.equal(first("get EXP-0412 witnessed"), "request_witness_signoff");
  assert.equal(first("who changed what? show the audit trail"), "view_audit_trail");
  assert.equal(ProcedureSearch.rank(doc, "make me a sandwich").length, 0);
});

test("search: deterministic, and flags unsupported requests and pulls out experiment ids", () => {
  const { doc } = makeWorld();
  assert.deepEqual(ProcedureSearch.rank(doc, "new experiment"), ProcedureSearch.rank(doc, "new experiment"));
  assert.equal(ProcedureSearch.unsupportedTerm(doc, "Export this experiment to my other notebook app"), "export");
  assert.equal(ProcedureSearch.unsupportedTerm(doc, "create an experiment"), null);
  assert.equal(ProcedureSearch.experimentId("sign exp 0412 please"), "EXP-0412");
  assert.equal(ProcedureSearch.experimentId("no id here"), null);
});

test("guide: showStep points at the real control, draws the trail and narrates", () => {
  const world = makeWorld();
  const guide = makeGuide(world);
  const result = world.page.showStep({ procedureId: "create_experiment", step: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.total, 5);
  assert.match(world.document.querySelector("#hr-trail").textContent, /Create an experiment/);
  assert.equal(world.document.querySelectorAll("#hr-trail li.now").length, 1);
  assert.equal(world.document.querySelector(".hr-halo") !== null, true);
  guide.stop();
  assert.equal(world.document.querySelector(".hr-halo"), null);
});

test("guide: a refused step shows the reason code on screen and no halo", () => {
  const world = makeWorld();
  makeGuide(world);
  const result = world.page.showStep({ procedureId: "create_experiment", step: 3 });
  assert.equal(result.ok, false);
  assert.equal(result.code, "not-on-page");
  assert.match(world.document.querySelector("#hr-trail").textContent, /not-on-page/);
  assert.equal(world.document.querySelector(".hr-halo"), null);
});
// The role switch can be POINTED at but never operated: this is the one thing a visitor asking
// "how do I become the witness" needs, and the assistant has no tool to do it for them.
test("role switch: the guide can point at the Witness and Scientist controls, and never changes the role", () => {
  const world = makeWorld();
  makeGuide(world);
  const before = JSON.stringify([world.page.getState(), world.page.audit()]);
  for (const [ask, procedureId, mark] of [
    ["How do I switch to the witness role?", "switch_to_witness", "persona_witness"],
    ["go back to scientist", "switch_to_scientist", "persona_scientist"],
  ]) {
    const found = world.page.findProcedure(ask);
    assert.equal(found.ok, true, ask);
    assert.equal(found.refused, false, ask);
    assert.equal(found.candidates[0].id, procedureId, ask);
    const shown = world.page.showStep({ procedureId, step: 1 });
    assert.equal(shown.ok, true, `${procedureId}: ${shown.reason}`);
    assert.equal(world.document.querySelector(".hr-halo") !== null, true, "a halo lands on the real control");
    assert.equal(world.page.guide.spotlight.targets[0].dataset.handrail, mark);
  }
  assert.equal(JSON.stringify([world.page.getState(), world.page.audit()]), before, "pointing changed nothing, not even the role");
  assert.equal(world.page.getState().persona, "scientist");
});

test("role switch: adding the two procedures did not steal any existing request", () => {
  const { doc } = makeWorld();
  const first = (text) => ProcedureSearch.rank(doc, text)[0]?.id;
  for (const [ask, want] of [
    ["How do we get EXP-0398 witnessed?", "request_witness_signoff"],
    ["I am the witness. How do I sign an experiment?", "request_witness_signoff"],
    ["How do I send my experiment to the witness?", "request_witness_signoff"],
    ["Send EXP-0412 to the witness.", "request_witness_signoff"],
    ["Sign EXP-0398", "request_witness_signoff"],
    ["Please sign EXP-0398 as the witness", "request_witness_signoff"],
    ["How do I create a new experiment?", "create_experiment"],
    ["Show me the audit trail.", "view_audit_trail"],
    ["Log the plate 3 assay with sample metadata", "log_assay_entry"],
  ]) {
    assert.equal(first(ask), want, ask);
  }
});

test("role switch: a role-switch step only points, so nothing can sign through it", () => {
  const { doc } = makeWorld();
  for (const id of ["switch_to_witness", "switch_to_scientist"]) {
    for (const step of doc.procedures[id].steps) {
      assert.equal(step.effect, "ui", `${id} only points`);
    }
  }
});



test("guide: an unsupported request is refused visibly and lists what the notebook can do", () => {
  const world = makeWorld();
  makeGuide(world);
  const found = world.page.findProcedure("Export this experiment to my other notebook app");
  assert.equal(found.refused, true);
  assert.equal(found.code, "unknown-procedure");
  assert.ok(found.canDo.includes("Create an experiment"));
  assert.match(world.document.querySelector("#hr-trail").textContent, /No step was invented/);
});

test("guide: the refusal never ends in a double full stop, whatever punctuation the request ends with", () => {
  const world = makeWorld();
  makeGuide(world);
  for (const request of ["Export this experiment to my other notebook app.", "Export it...", "Export it?!", "  Export it .  "]) {
    const found = world.page.findProcedure(request);
    assert.equal(found.refused, true, request);
    assert.doesNotMatch(found.reason, /\.\./, `no double full stop for: ${request}`);
    assert.doesNotMatch(found.reason, /[.!?]"/, `no stray punctuation inside the quotes for: ${request}`);
    assert.match(found.reason, /It will not invent one\.$/);
  }
  assert.doesNotMatch(world.document.querySelector("#hr-trail").textContent, /\.\./);
});

test("guide: the model's text can never inject markup into the trail", () => {
  const world = makeWorld();
  makeGuide(world);
  world.page.findProcedure('<img src=x onerror="window.pwned=1"> export');
  assert.equal(world.document.querySelector("#hr-trail img"), null);
  assert.equal(world.dom.window.pwned, undefined);
});

test("guide: showStep never clicks or changes data", () => {
  const world = makeWorld();
  makeGuide(world);
  const before = JSON.stringify(world.page.getState().experiments);
  const auditBefore = world.page.audit().length;
  world.page.openView("experiment", "EXP-0398");
  world.page.setPersona("witness");
  world.page.showStep({ procedureId: "request_witness_signoff", step: 5 });
  assert.equal(JSON.stringify(world.page.getState().experiments), before);
  assert.equal(world.page.audit().length, auditBefore);
});

test("tour: plays the whole script through the real guide and each beat does what its caption says", async () => {
  const world = makeWorld();
  makeGuide(world);
  const tour = new Tour({ page: world.page, win: world.dom.window, delay: 1 });
  const report = await tour.run();
  assert.equal(report.length, Tour.SCRIPT.length);
  const asked = report.filter((entry, index) => Tour.SCRIPT[index].ask);
  assert.ok(asked.length >= 6, "most beats go through the real search and gate");
  assert.equal(report[0].result.ok, true, "first beat highlights a real control");
  const refusal = report.find((entry, index) => /Export/.test(Tour.SCRIPT[index].ask || ""));
  assert.equal(refusal.result.refused, true, "the export request is refused on screen");
  assert.equal(report.find((entry, index) => Tour.SCRIPT[index].plan).result.ok, true, "the preview card was shown");
  for (const entry of report.filter((one, index) => Tour.SCRIPT[index].ask && !/Export/.test(Tour.SCRIPT[index].ask))) {
    assert.equal(entry.result.ok, true, `${entry.caption} is a step the gate could prove`);
  }
});

test("tour: every caption is labelled scripted, and the script covers the card, the dialog, Worn Paths, a link and the Hub", () => {
  assert.match(Tour.SCRIPT[0].caption, /Scripted tour, no AI model/);
  const hooks = Tour.SCRIPT.filter((beat) => beat.hook).map((beat) => beat.hook);
  assert.deepEqual(hooks, ["signDialog", "worn", "link", "hub"]);
  assert.ok(Tour.SCRIPT.some((beat) => beat.plan), "the plan preview card");
  assert.ok(Tour.SCRIPT.length >= 12, "a tour with some substance");
});

test("tour: it NEVER signs, never approves a plan and never saves for the visitor", async () => {
  const world = makeWorld();
  makeGuide(world);
  const calls = [];
  for (const name of ["signOff", "approvePlan", "doStep", "saveEntry", "attachMetadata", "requestWitness", "createExperiment", "createNotebook"]) {
    const real = world.page[name].bind(world.page);
    world.page[name] = (...args) => { calls.push(name); return real(...args); };
  }
  const tour = new Tour({ page: world.page, win: world.dom.window, delay: 1 });
  await tour.run();
  assert.deepEqual(calls, [], "none of the data-changing calls was made");
});

test("tour: the visitor's own notebook, role, screen and pending plan are put back exactly when it ends", async () => {
  const world = makeWorld();
  makeGuide(world);
  world.page.createNotebook({ title: "My own notebook", project: "Mine" });
  world.page.openView("plates");
  world.page.setPersona("witness");
  const plan = world.page.proposePlan({ title: "My own plan", steps: [{ kind: "create_notebook", title: "Another", project: "Own" }] });
  const before = JSON.stringify([world.page.getState(), world.page.audit(), world.page.ui, world.page.plans.view()]);
  const tour = new Tour({ page: world.page, win: world.dom.window, delay: 1 });
  await tour.run();
  assert.equal(JSON.stringify([world.page.getState(), world.page.audit(), world.page.ui, world.page.plans.view()]), before, "everything is as the visitor left it");
  assert.equal(world.page.plans.view().planId, plan.planId, "their plan is still the pending one");
});

test("tour: stopping it halfway also puts the visitor's notebook back", async () => {
  const world = makeWorld();
  makeGuide(world);
  world.page.createNotebook({ title: "My own notebook", project: "Mine" });
  const before = JSON.stringify([world.page.getState(), world.page.audit()]);
  const tour = new Tour({ page: world.page, win: world.dom.window, delay: 30 });
  const running = tour.run();
  await new Promise((resolve) => world.dom.window.setTimeout(resolve, 100));
  tour.stop();
  await running;
  assert.equal(JSON.stringify([world.page.getState(), world.page.audit()]), before);
  assert.equal(world.document.querySelector(".hr-halo"), null, "no halo is left behind");
});

test("tour: a stage the page does not provide is reported as skipped, never faked", async () => {
  const world = makeWorld();
  makeGuide(world);
  const tour = new Tour({ page: world.page, win: world.dom.window, delay: 1, hooks: { worn: async () => ({ ok: true, replayed: true }) } });
  const report = await tour.run();
  const stages = report.filter((entry, index) => Tour.SCRIPT[index].hook).map((entry) => entry.result);
  assert.deepEqual(stages.map((result) => Boolean(result.skipped)), [true, false, true, true]);
});
