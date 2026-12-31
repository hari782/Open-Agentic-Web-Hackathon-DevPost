/**
 * The plan: what "Do it for me" is allowed to do, and the single-use approval that must
 * exist before any of it runs.
 *
 * Flow: the assistant PROPOSES a plan (propose_plan). The page shows its own preview card
 * listing every step with "Do these N" and "Cancel". Only a click on that card, a real
 * user gesture on the page, calls approve(). approve() mints a token that lives only in
 * this object's memory. The model never sees it and cannot supply it, because no action
 * returns it and no action accepts it. do_step then asks consume(); a missing, spent or
 * mismatched approval is refused.
 *
 * Pure logic with no DOM, so every rule is unit tested.
 */
export class PlanStore {
  static MAX_STEPS = 12;

  /**
   * :param random: A function returning a hard-to-guess string. Tests pass a fixed one.
   */
  constructor(random = () => `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`) {
    this.random = random;
    this.plan = null;
    this.token = null;
    this.nextId = 1;
  }

  /**
   * Record a proposed plan, replacing any earlier one. Proposing never approves.
   *
   * :param steps: [{kind, label, args}] already validated by the page.
   * :param title: A short heading for the card.
   * :return: {ok: true, planId, count} or a refusal.
   */
  propose(steps, title) {
    if (!Array.isArray(steps) || steps.length === 0 || steps.length > PlanStore.MAX_STEPS) {
      return { ok: false, reason: `A plan needs 1 to ${PlanStore.MAX_STEPS} steps.` };
    }
    const planId = `plan-${this.nextId}`;
    this.nextId += 1;
    this.plan = { planId, title, steps: steps.map((step) => ({ ...step, done: false })), approved: false, cancelled: false, ctx: {} };
    this.token = null;
    return { ok: true, planId, count: steps.length };
  }

  /**
   * Approve the pending plan. Called only by the preview card's button handler.
   *
   * :param planId: The plan the person is looking at. A stale card cannot approve a new plan.
   * :return: {ok: true} or a refusal.
   */
  approve(planId) {
    if (!this.plan || this.plan.planId !== planId || this.plan.cancelled) {
      return { ok: false, reason: "That plan is no longer pending." };
    }
    if (this.plan.approved) {
      return { ok: false, reason: "That plan was already approved." };
    }
    this.plan.approved = true;
    this.token = this.random();
    return { ok: true };
  }

  /**
   * Cancel the pending plan. Nothing runs, and the approval is destroyed.
   *
   * :return: {ok: true}.
   */
  cancel() {
    if (this.plan) {
      this.plan.cancelled = true;
    }
    this.token = null;
    return { ok: true };
  }

  /**
   * Claim the next step of the approved plan. Every step needs the plan to be approved and
   * not cancelled, and steps run in order, once each.
   *
   * :param planId: The plan the caller says it is running.
   * :param guard: Optional function (step) -> null or {code, reason}. A refusal here leaves
   *   the step unclaimed, so a refused step is never silently skipped.
   * :return: {ok: true, index, step} or a refusal with a code.
   */
  consume(planId, guard = () => null) {
    if (!this.plan || this.plan.planId !== planId) {
      return { ok: false, code: "no-plan", reason: "There is no such plan. Propose a plan first." };
    }
    if (this.plan.cancelled) {
      return { ok: false, code: "cancelled", reason: "The visitor cancelled this plan. Nothing will run." };
    }
    if (!this.plan.approved || !this.token) {
      return { ok: false, code: "awaiting-approval", reason: "The visitor has not approved this plan yet. Ask them to press Do these steps on the card." };
    }
    const index = this.plan.steps.findIndex((step) => !step.done);
    if (index === -1) {
      return { ok: false, code: "finished", reason: "Every step of this plan has already run." };
    }
    const blocked = guard(this.plan.steps[index]);
    if (blocked) {
      return { ok: false, code: blocked.code, reason: blocked.reason };
    }
    this.plan.steps[index].done = true;
    return { ok: true, index, step: { ...this.plan.steps[index] }, total: this.plan.steps.length, remaining: this.plan.steps.filter((step) => !step.done).length };
  }

  /**
   * A copy of the plan state, so the scripted tour can put the visitor's own pending plan
   * back after it has shown its own.
   *
   * :return: An opaque value for load().
   */
  save() {
    return { plan: this.plan ? structuredClone(this.plan) : null, token: this.token, nextId: this.nextId };
  }

  /**
   * Put back what save() took.
   *
   * :param saved: A value from save().
   */
  load(saved) {
    this.plan = saved.plan ? structuredClone(saved.plan) : null;
    this.token = saved.token;
    this.nextId = saved.nextId;
  }

  /**
   * Put a claimed step back, because the notebook refused it. The plan stays on that step,
   * so a refused step is never counted as done and never skipped.
   *
   * :param index: The step's index, from consume().
   */
  release(index) {
    if (this.plan && this.plan.steps[index]) {
      this.plan.steps[index].done = false;
    }
  }

  /**
   * The ids created by earlier steps of the running plan, so a later step can say "last".
   *
   * :return: The mutable context object, or null when there is no plan.
   */
  context() {
    return this.plan ? this.plan.ctx : null;
  }

  /**
   * A read-only view for the card and the tests.
   *
   * :return: The plan without the token, or null.
   */
  view() {
    if (!this.plan) {
      return null;
    }
    return { planId: this.plan.planId, title: this.plan.title, approved: this.plan.approved, cancelled: this.plan.cancelled, failure: this.plan.failure || null, steps: this.plan.steps.map((step) => ({ ...step })) };
  }

  /**
   * Whether an approval token exists. The token itself is never exposed.
   *
   * :return: True when the plan is approved and live.
   */
  hasApproval() {
    return this.token !== null && this.plan !== null && !this.plan.cancelled;
  }
}
