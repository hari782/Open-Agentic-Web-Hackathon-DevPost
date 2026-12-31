import test from "node:test";
import assert from "node:assert/strict";
import { PlanStore } from "../../benchwise/handrail/plan.js";

test("plan store: propose never approves, and consume refuses until the card approves", () => {
  const plans = new PlanStore(() => "tok");
  plans.propose([{ kind: "create_notebook", label: "x" }], "Plan one");
  assert.equal(plans.hasApproval(), false);
  const refused = plans.consume("plan-1");
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "awaiting-approval");
});

test("plan store: approval is bound to one plan id, and a stale card cannot approve a new plan", () => {
  const plans = new PlanStore(() => "tok");
  plans.propose([{ kind: "create_notebook", label: "a" }], "First plan");
  plans.propose([{ kind: "create_notebook", label: "b" }], "Second plan");
  assert.equal(plans.approve("plan-1").ok, false, "the first card is stale");
  assert.equal(plans.consume("plan-2").code, "awaiting-approval");
  assert.equal(plans.approve("plan-2").ok, true);
  assert.equal(plans.consume("plan-1").code, "no-plan", "the old plan id runs nothing");
});

test("plan store: cancel destroys the approval and nothing runs afterwards", () => {
  const plans = new PlanStore(() => "tok");
  plans.propose([{ kind: "create_notebook", label: "a" }], "Plan one");
  plans.approve("plan-1");
  plans.cancel();
  assert.equal(plans.hasApproval(), false);
  assert.equal(plans.consume("plan-1").code, "cancelled");
  assert.equal(plans.approve("plan-1").ok, false);
});

test("plan store: steps run once each, in order, and then it is finished", () => {
  const plans = new PlanStore(() => "tok");
  plans.propose([{ kind: "create_notebook", label: "a" }, { kind: "create_notebook", label: "b" }], "Two steps");
  plans.approve("plan-1");
  assert.equal(plans.consume("plan-1").index, 0);
  assert.equal(plans.consume("plan-1").index, 1);
  assert.equal(plans.consume("plan-1").code, "finished");
});

test("plan store: a guard refusal leaves the step unclaimed, so it is never silently skipped", () => {
  const plans = new PlanStore(() => "tok");
  plans.propose([{ kind: "sign", label: "a" }, { kind: "create_notebook", label: "b" }], "Guarded");
  plans.approve("plan-1");
  const blocked = plans.consume("plan-1", () => ({ code: "irreversible", reason: "no" }));
  assert.equal(blocked.code, "irreversible");
  assert.equal(plans.consume("plan-1").index, 0, "the same step is still next");
});

test("plan store: an empty or oversized plan is refused", () => {
  const plans = new PlanStore(() => "tok");
  assert.equal(plans.propose([], "Empty").ok, false);
  assert.equal(plans.propose(new Array(13).fill({ kind: "x", label: "y" }), "Huge").ok, false);
  assert.equal(plans.view(), null);
});

test("plan store: the token is never exposed through the view or any return value", () => {
  const plans = new PlanStore(() => "SECRET-TOKEN");
  plans.propose([{ kind: "create_notebook", label: "a" }], "Plan one");
  const approved = plans.approve("plan-1");
  const text = JSON.stringify([plans.view(), approved, plans.consume("plan-1")]);
  assert.doesNotMatch(text, /SECRET-TOKEN/);
});
