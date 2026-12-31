import test from "node:test";
import assert from "node:assert/strict";
import { PlanRunner } from "../../benchwise/handrail/runner.js";
import { PlanCard } from "../../benchwise/handrail/plan-card.js";
import { makeWorld } from "./world.mjs";

/**
 * A world with the plan runner installed, like the real page after guide-boot.
 *
 * :return: The test world.
 */
function planWorld() {
  const world = makeWorld();
  PlanRunner.install(world.page);
  return world;
}

const NEW_EXPERIMENT_PLAN = {
  title: "Create Drug Discovery with a Compound Analysis experiment",
  steps: [
    { kind: "create_notebook", title: "Drug Discovery", project: "Pharma" },
    { kind: "create_experiment", notebook: "last", title: "Compound Analysis" },
  ],
};

test("runner: do_step before approval is refused and changes nothing", () => {
  const world = planWorld();
  const proposed = world.page.proposePlan(NEW_EXPERIMENT_PLAN);
  assert.equal(proposed.ok, true);
  const before = world.page.audit().length;
  const result = world.page.doStep({ planId: proposed.planId });
  assert.equal(result.ok, false);
  assert.equal(result.code, "awaiting-approval");
  assert.equal(world.page.audit().length, before);
});

test("runner: after approval the steps run through the page's methods, the second using the first's result", () => {
  const world = planWorld();
  const { planId } = world.page.proposePlan(NEW_EXPERIMENT_PLAN);
  assert.equal(world.page.approvePlan(planId).ok, true);
  const first = world.page.doStep({ planId });
  assert.equal(first.ok, true);
  assert.equal(first.remaining, 1);
  const second = world.page.doStep({ planId });
  assert.equal(second.ok, true);
  assert.equal(second.remaining, 0);
  const state = world.page.getState();
  assert.ok(state.notebooks.some((notebook) => notebook.title === "Drug Discovery"));
  assert.ok(state.experiments.find((experiment) => experiment.title === "Compound Analysis"));
  assert.equal(world.page.audit().at(-1).via, "agent", "the audit trail says the assistant did it");
});

test("runner: Cancel runs nothing", () => {
  const world = planWorld();
  const { planId } = world.page.proposePlan(NEW_EXPERIMENT_PLAN);
  world.page.cancelPlan();
  const before = world.page.getState().notebooks.length;
  assert.equal(world.page.doStep({ planId }).code, "cancelled");
  assert.equal(world.page.getState().notebooks.length, before);
});

test("runner: a plan can never contain a sign-off or any unknown kind", () => {
  const world = planWorld();
  for (const kind of ["sign_off", "witness_sign_off", "request_signoff", "delete_experiment", "click", undefined]) {
    const result = world.page.proposePlan({ title: "Sneaky plan", steps: [{ kind }] });
    assert.equal(result.ok, false, String(kind));
    assert.match(result.reason, /not something a plan can do/);
  }
  assert.equal(world.page.plans.view(), null, "nothing was stored");
});

test("runner: a step the notebook refuses is reported, never skipped silently", () => {
  const world = planWorld();
  const { planId } = world.page.proposePlan({ title: "Bad notebook", steps: [{ kind: "create_notebook", title: "x", project: "P" }] });
  world.page.approvePlan(planId);
  const result = world.page.doStep({ planId });
  assert.equal(result.ok, false);
  assert.equal(result.code, "step-refused");
  assert.match(result.reason, /3 to 60/);
  assert.equal(world.page.plans.view().steps[0].done, false, "a refused step is not counted as done");
  assert.equal(world.page.doStep({ planId }).code, "step-refused", "trying again retries the SAME step, it does not move on");
});

test("runner: plan steps take no persona, and send-to-witness is refused while the page is on the witness", () => {
  const world = planWorld();
  world.page.setPersona("witness");
  const { planId } = world.page.proposePlan({ title: "Send to witness", steps: [{ kind: "send_to_witness", experimentId: "EXP-0412" }] });
  world.page.approvePlan(planId);
  const result = world.page.doStep({ planId });
  assert.equal(result.ok, false);
  assert.match(result.reason, /Only the scientist/);
});

test("card: model text in a title or step cannot inject markup into the card", () => {
  const world = planWorld();
  const box = world.document.createElement("div");
  world.document.body.append(box);
  const card = new PlanCard(world.page, box);
  world.page.proposePlan({ title: "Injection <img src=x onerror=alert(1)>", steps: [{ kind: "create_notebook", title: "<script>alert(1)</script>", project: "P" }] });
  card.render();
  assert.equal(box.querySelector("img"), null);
  assert.equal(box.querySelector("script"), null);
});

test("card: a scripted (untrusted) click cannot approve, only a real user gesture can", () => {
  const world = planWorld();
  const box = world.document.createElement("div");
  world.document.body.append(box);
  const card = new PlanCard(world.page, box);
  const { planId } = world.page.proposePlan(NEW_EXPERIMENT_PLAN);
  card.render();
  box.querySelector('[data-plan="approve"]').click();
  assert.equal(world.page.plans.hasApproval(), false, "a synthetic click is not isTrusted, so it is ignored");
  assert.equal(world.page.doStep({ planId }).code, "awaiting-approval");
});
