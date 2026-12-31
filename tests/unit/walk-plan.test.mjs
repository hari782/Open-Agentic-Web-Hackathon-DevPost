import test from "node:test";
import assert from "node:assert/strict";
import { setup, settle, nowStep } from "./walk-helpers.mjs";

/**
 * Press one of the trail's buttons.
 *
 * :param world: The test world.
 * :param act: The button's data-hr-act.
 * :param key: The button's data-hr-key, for a choice button.
 */
function trailButton(world, act, key = null) {
  const selector = key ? `#hr-trail [data-hr-act="${act}"][data-hr-key="${key}"]` : `#hr-trail [data-hr-act="${act}"]`;
  const button = world.document.querySelector(selector);
  assert.ok(button, `trail button ${act} exists`);
  button.click();
}

/**
 * Fill the "Do it for me" form and submit it.
 *
 * :param world: The test world.
 * :param values: {fieldName: value}.
 */
function submitForm(world, values) {
  const form = world.document.querySelector("#hr-trail form");
  for (const [name, value] of Object.entries(values)) {
    form.querySelector(`[name="${name}"]`).value = value;
  }
  form.dispatchEvent(new world.dom.window.Event("submit", { bubbles: true, cancelable: true }));
}

test("do it for me: asks only what the page cannot know, then shows the plan card and changes nothing", () => {
  const { world } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  trailButton(world, "doit");
  const names = [...world.document.querySelectorAll("#hr-trail form [name]")].map((field) => field.name);
  assert.deepEqual(names, ["notebook", "title"]);
  submitForm(world, { notebook: "Assay development", title: "Plate edge effect check" });
  const plan = world.page.plans.view();
  assert.equal(plan.steps.length, 1);
  assert.equal(plan.steps[0].kind, "create_experiment");
  assert.equal(plan.approved, false, "proposing never approves");
  assert.equal(world.page.getState().experiments.length, 3, "nothing was created yet");
  assert.equal(world.document.querySelector("#hr-trail").hidden, true, "the trail hands over to the plan card");
});

test("do it for me: a bad answer is explained in the form and no plan is made", () => {
  const { world } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  trailButton(world, "doit");
  submitForm(world, { title: "ab" });
  assert.match(world.document.querySelector("#hr-trail .hr-error").textContent, /at least 3/);
  assert.equal(world.page.plans.view(), null);
});

test("do it for me: logging a result asks for the readout and offers that plate's samples", () => {
  const { world } = setup();
  world.page.openView("experiment", "EXP-0412");
  world.page.showStep({ procedureId: "log_assay_entry", step: 3, key: "EXP-0412" });
  trailButton(world, "doit");
  const sample = () => [...world.document.querySelectorAll('#hr-trail [name="sample"] option')].map((option) => option.value);
  const first = sample();
  assert.ok(first.length >= 2);
  const plate = world.document.querySelector('#hr-trail [name="plate"]');
  plate.value = "3";
  plate.dispatchEvent(new world.dom.window.Event("change", { bubbles: true }));
  assert.notDeepEqual(sample(), first, "the sample list follows the chosen plate");
  assert.equal(world.document.querySelector('#hr-trail [name="plate"]').value, "3", "the form keeps what was typed");
  submitForm(world, { readout: "123.5" });
  const plan = world.page.plans.view();
  assert.deepEqual(plan.steps.map((step) => step.kind), ["log_entry", "attach_metadata"]);
  assert.match(plan.steps[0].label, /plate 3, readout 123.5 on EXP-0412/);
});

test("do it for me: signing is never offered, and a plan can never contain it", () => {
  const { world } = setup();
  world.page.openView("experiment", "EXP-0398");
  world.page.showStep({ procedureId: "request_witness_signoff", step: 1 });
  world.page.openView("experiments");
  world.page.showStep({ procedureId: "request_witness_signoff", step: 1 });
  trailButton(world, "doit");
  assert.match(world.document.querySelector("#hr-trail").textContent, /can never sign/);
  const options = [...world.document.querySelectorAll('#hr-trail [name="experiment"] option')].map((option) => option.value);
  assert.ok(!options.includes("EXP-0398"), "an experiment already awaiting the witness is not offered");
  const before = JSON.stringify(world.page.getState().experiments);
  assert.equal(world.page.proposePlan({ title: "Sign it", steps: [{ kind: "witness_sign_off", experimentId: "EXP-0398" }] }).ok, false);
  assert.equal(JSON.stringify(world.page.getState().experiments), before);
});

test("do it for me: after the person approves the card the page runs the steps itself, and the audit trail says so", () => {
  const { world } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  trailButton(world, "doit");
  submitForm(world, { notebook: "Assay development", title: "Plate edge effect check" });
  const { planId } = world.page.plans.view();
  assert.equal(world.page.getState().experiments.length, 3, "nothing runs before approval");
  assert.equal(world.page.approvePlan(planId).ok, true, "approvePlan is what the card's real click calls");
  const state = world.page.getState();
  assert.equal(state.experiments.length, 4, "the experiment was created");
  assert.equal(world.page.audit().at(-1).via, "agent", "the audit trail marks it as done by the assistant path");
  assert.equal(world.page.plans.view().steps.every((step) => step.done), true);
});

test("do it for me: a plan a MODEL proposes never runs itself after approval", () => {
  const { world } = setup();
  const proposed = world.page.proposePlan({ title: "Make an experiment", steps: [{ kind: "create_experiment", notebook: "Assay development", title: "Model made this" }] });
  assert.equal(proposed.ok, true);
  world.page.approvePlan(proposed.planId);
  assert.equal(world.page.getState().experiments.length, 3, "approval alone runs nothing for a model's plan: only do_step does");
  assert.equal(world.page.doStep({ planId: proposed.planId }).ok, true);
  assert.equal(world.page.getState().experiments.length, 4);
});

test("do it for me: a step the notebook refuses stops the plan, says why, and never skips ahead", () => {
  const { world } = setup();
  const proposed = world.page.proposeOwnPlan({
    title: "Two notebooks with one name",
    steps: [
      { kind: "create_notebook", title: "Brand new notebook", project: "Demo" },
      { kind: "create_notebook", title: "Brand new notebook", project: "Demo" },
      { kind: "create_notebook", title: "Third notebook", project: "Demo" },
    ],
  });
  assert.equal(proposed.ok, true);
  world.page.approvePlan(proposed.planId);
  const view = world.page.plans.view();
  assert.deepEqual(view.steps.map((step) => step.done), [true, false, false], "stopped at the refused step; the third was not run");
  assert.match(view.failure, /already exists/);
  assert.equal(world.page.getState().notebooks.length, 4, "only the first notebook was created");
});

