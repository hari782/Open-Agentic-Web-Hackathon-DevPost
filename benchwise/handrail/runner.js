import { PlanStore } from "../handrail/plan.js";

/**
 * Plan-driven "Do it for me". The assistant proposes a plan; the page shows its own
 * preview card; only the card's button approves it; do_step then runs one approved step at
 * a time through the SAME page methods the buttons call.
 *
 * Rules enforced here, each with a test:
 *   - do_step refuses any irreversible step and points to request_signoff, so "Do it for
 *     me" can never sign something without the separate confirmation.
 *   - do_step never dispatches a synthetic click. It calls the page's own methods.
 *   - The approval is minted only by approvePlan(), which no model action can call.
 *   - No step takes a persona. The page's current role decides.
 */
export class PlanRunner {
  static KINDS = ["create_notebook", "create_experiment", "log_entry", "attach_metadata", "send_to_witness"];

  /**
   * Install the plan methods on a BenchPage instance.
   *
   * :param page: The BenchPage.
   */
  static install(page) {
    page.plans = new PlanStore();
    page.proposePlan = (args) => PlanRunner.propose(page, args);
    // Only the page's own trail buttons call this one. It is not a site action, so a model
    // cannot reach it. The plan still needs a real click on the preview card; once that
    // click has approved it, the page runs the steps itself (there is no model to do it).
    page.proposeOwnPlan = (args) => PlanRunner.propose(page, args, true);
    page.approvePlan = (planId) => PlanRunner.approve(page, planId);
    page.cancelPlan = () => PlanRunner.cancel(page);
    page.doStep = (args) => PlanRunner.doStep(page, args);
  }

  /**
   * Validate a proposed plan against the real notebook, without changing anything, and
   * keep it for the preview card.
   *
   * :param page: The BenchPage.
   * :param args: {title, steps: [{kind, ...fields}]}.
   * :param runsItself: True when the page, not a model, runs the steps after approval.
   * :return: {ok: true, planId, preview} or a refusal naming the bad step.
   */
  static propose(page, args, runsItself = false) {
    const title = typeof args?.title === "string" ? args.title.trim().slice(0, 80) : "";
    const raw = Array.isArray(args?.steps) ? args.steps : [];
    if (title.length < 3) {
      return { ok: false, reason: "Give the plan a short title.", field: "title" };
    }
    const steps = [];
    for (let index = 0; index < raw.length; index += 1) {
      const check = PlanRunner.check(page, raw[index], index);
      if (!check.ok) {
        return { ok: false, reason: `Step ${index + 1}: ${check.reason}`, field: "steps" };
      }
      steps.push(check.step);
    }
    const stored = page.plans.propose(steps, title);
    if (!stored.ok) {
      return { ok: false, reason: stored.reason, field: "steps" };
    }
    page.plans.plan.runsItself = runsItself;
    page.changed();
    return { ok: true, planId: stored.planId, count: stored.count, preview: steps.map((step) => step.label), note: "Waiting for the visitor to approve on the card. Call website_do_step only after they do." };
  }

  /**
   * Check one proposed step and turn it into a labelled, validated step. Irreversible
   * kinds are not in KINDS at all, so they can never be part of a plan.
   *
   * :param page: The BenchPage.
   * :param raw: The model's step.
   * :param index: The step's position, for messages.
   * :return: {ok: true, step} or a refusal.
   */
  static check(page, raw, index) {
    const kind = raw?.kind;
    if (!PlanRunner.KINDS.includes(kind)) {
      return { ok: false, reason: `"${String(kind).slice(0, 30)}" is not something a plan can do. Signing is always done separately, with its own confirmation.` };
    }
    const step = { kind };
    const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
    if (kind === "create_notebook") {
      Object.assign(step, { title: text(raw.title, 60), project: text(raw.project, 40) });
      step.label = `Create the notebook "${step.title}" (${step.project})`;
    } else if (kind === "create_experiment") {
      Object.assign(step, { notebook: text(raw.notebook, 60), title: text(raw.title, 80) });
      step.label = `Create the experiment "${step.title}" in ${step.notebook === "last" ? "the notebook created above" : `"${step.notebook}"`}`;
    } else if (kind === "log_entry") {
      Object.assign(step, { experimentId: text(raw.experimentId, 12) || "last", plate: raw.plate, readout: raw.readout, notes: text(raw.notes, 280) });
      step.label = `Log plate ${step.plate}, readout ${step.readout} on ${step.experimentId === "last" ? "the experiment created above" : step.experimentId}`;
    } else if (kind === "attach_metadata") {
      Object.assign(step, { experimentId: text(raw.experimentId, 12) || "last", sampleId: text(raw.sampleId, 20) });
      step.label = `Attach the metadata of sample ${step.sampleId} to the last entry of ${step.experimentId === "last" ? "the experiment above" : step.experimentId}`;
    } else {
      Object.assign(step, { experimentId: text(raw.experimentId, 12) || "last" });
      step.label = `Send ${step.experimentId === "last" ? "the experiment above" : step.experimentId} to the witness`;
    }
    return { ok: true, step };
  }

  /**
   * Approve a plan. Called only by the preview card's button.
   *
   * :param page: The BenchPage.
   * :param planId: The plan on the card.
   * :return: The store's answer.
   */
  static approve(page, planId) {
    const result = page.plans.approve(planId);
    if (result.ok && page.plans.plan.runsItself) {
      PlanRunner.runAll(page, planId);
    }
    page.changed();
    return result;
  }

  /**
   * Run every step of an approved plan that the page runs itself, in order, through
   * doStep, so the same approval, step and sign-off rules apply as for a model. A step the
   * notebook refuses stops the plan, and the card says why.
   *
   * :param page: The BenchPage.
   * :param planId: The approved plan.
   */
  static runAll(page, planId) {
    for (;;) {
      const outcome = page.doStep({ planId });
      if (!outcome.ok) {
        page.plans.plan.failure = outcome.reason;
        return;
      }
      if (outcome.remaining === 0) {
        return;
      }
    }
  }

  /**
   * Cancel the pending plan.
   *
   * :param page: The BenchPage.
   * :return: {ok: true}.
   */
  static cancel(page) {
    const result = page.plans.cancel();
    page.changed();
    return result;
  }

  /**
   * Run the next step of the approved plan through the page's own methods.
   *
   * :param page: The BenchPage.
   * :param args: {planId}.
   * :return: {ok: true, did, remaining} or a refusal.
   */
  static doStep(page, args) {
    const guard = (step) => (PlanRunner.KINDS.includes(step.kind)
      ? null
      : { code: "irreversible", reason: "That step cannot be undone, so it is never run from a plan. Use website_request_signoff, which asks the visitor to confirm." });
    const claim = page.plans.consume(args?.planId, guard);
    if (!claim.ok) {
      return claim;
    }
    const outcome = PlanRunner.run(page, claim.step, page.plans.context());
    if (!outcome.ok) {
      page.plans.release(claim.index);
      return { ok: false, code: "step-refused", reason: `Step ${claim.index + 1} was refused: ${outcome.reason}`, remaining: claim.remaining + 1 };
    }
    return { ok: true, did: claim.step.label, step: claim.index + 1, total: claim.total, remaining: claim.remaining };
  }

  /**
   * Run one claimed step through the page's own methods. No element is clicked: the same
   * functions the buttons call do the work, so the same rules apply.
   *
   * :param page: The BenchPage.
   * :param step: The claimed step.
   * :param ctx: The plan's context, which remembers ids created by earlier steps.
   * :return: The page method's result.
   */
  static run(page, step, ctx) {
    const resolveExperiment = () => (step.experimentId === "last" ? ctx.experimentId : step.experimentId);
    if (step.kind === "create_notebook") {
      const result = page.createNotebook({ title: step.title, project: step.project }, "agent");
      if (result.ok) {
        ctx.notebookId = result.notebook.id;
      }
      return result;
    }
    if (step.kind === "create_experiment") {
      const found = page.getState().notebooks.find((notebook) => notebook.title.toLowerCase() === step.notebook.toLowerCase());
      const notebookId = step.notebook === "last" ? ctx.notebookId : found?.id;
      const result = page.createExperiment({ notebookId, title: step.title }, "agent");
      if (result.ok) {
        ctx.experimentId = result.experiment.id;
      }
      return result;
    }
    if (step.kind === "log_entry") {
      const result = page.saveEntry({ experimentId: resolveExperiment(), plate: step.plate, readout: step.readout, notes: step.notes }, "agent");
      if (result.ok) {
        ctx.entryId = result.entry.id;
      }
      return result;
    }
    if (step.kind === "attach_metadata") {
      return page.attachMetadata({ experimentId: resolveExperiment(), entryId: ctx.entryId, sampleId: step.sampleId }, "agent");
    }
    return page.requestWitness({ experimentId: resolveExperiment() }, "agent");
  }
}
