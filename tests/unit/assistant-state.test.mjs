import test from "node:test";
import assert from "node:assert/strict";
import { PlanRunner } from "../../benchwise/handrail/runner.js";
import { makeWorld } from "./world.mjs";

const PLAN = { title: "Make a notebook", steps: [{ kind: "create_notebook", title: "Pilot Studies", project: "Oncology" }] };

/**
 * A world with the plan machinery installed.
 *
 * :return: The test world.
 */
function planWorld() {
  const world = makeWorld();
  PlanRunner.install(world.page);
  return world;
}

test("assistant state: with no plan waiting, plan is null", () => {
  assert.equal(planWorld().page.getState().plan, null);
});

test("assistant state: a proposed plan shows as NOT approved, so the assistant knows to wait", () => {
  const world = planWorld();
  const { planId } = world.page.proposePlan(PLAN);
  const plan = world.page.getState().plan;
  assert.equal(plan.planId, planId);
  assert.equal(plan.approved, false);
  assert.equal(plan.done, 0);
  assert.equal(plan.total, 1);
});

test("assistant state: after the card approves, the assistant can SEE it and then run the steps", () => {
  const world = planWorld();
  const { planId } = world.page.proposePlan(PLAN);
  assert.equal(world.page.doStep({ planId }).code, "awaiting-approval");
  world.page.approvePlan(planId);
  assert.equal(world.page.getState().plan.approved, true);
  assert.equal(world.page.doStep({ planId }).ok, true);
  assert.equal(world.page.getState().plan.done, 1);
});

test("assistant state: it never leaks the approval token or any way to approve", () => {
  const world = planWorld();
  const { planId } = world.page.proposePlan(PLAN);
  world.page.approvePlan(planId);
  const text = JSON.stringify(world.page.getState());
  assert.doesNotMatch(text, /token/i);
  assert.deepEqual(Object.keys(world.page.getState().plan).sort(), ["approved", "cancelled", "done", "failure", "planId", "title", "total"]);
  assert.equal(world.page.plans.token === null, false, "the token exists only inside the store");
});

test("assistant state: a cancelled plan is reported as cancelled", () => {
  const world = planWorld();
  world.page.proposePlan(PLAN);
  world.page.cancelPlan();
  assert.equal(world.page.getState().plan.cancelled, true);
});
