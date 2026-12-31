import { esc } from "../js/html.js";

/**
 * The plan preview card: what "Do it for me" will do, in plain words, with exactly two
 * buttons. This card is the only code that can approve a plan, and it does so only from a
 * real click handler on the page. It is non-modal and never takes focus, so it cannot hide
 * the chat box from the conformance page driver.
 */
export class PlanCard {
  /**
   * :param page: The BenchPage.
   * :param box: The element the card draws into.
   */
  constructor(page, box) {
    this.page = page;
    this.box = box;
    this.shown = null;
    box.addEventListener("click", (event) => this.onClick(event));
  }

  /**
   * Redraw the card from the plan store's state. A plan that has just appeared is brought into
   * view: it is asked for in the chat, at the bottom of the page, while the card sits above the
   * notebook, so without this the visitor would never see the button that approves it.
   */
  render() {
    const plan = this.page.plans.view();
    if (!plan || plan.cancelled) {
      this.box.hidden = true;
      this.box.replaceChildren();
      this.shown = null;
      return;
    }
    this.box.hidden = false;
    const done = plan.steps.filter((step) => step.done).length;
    const items = plan.steps.map((step) => `<li class="${step.done ? "done" : ""}">${esc(step.label)}${step.done ? " ✓" : ""}</li>`).join("");
    const state = plan.approved
      ? `<p class="plan-state" role="status">Approved. ${done} of ${plan.steps.length} done.</p>${plan.failure ? `<p class="plan-fail" role="alert">Stopped: ${esc(plan.failure)}</p>` : ""}`
      : "";
    const buttons = plan.approved
      ? ""
      : `<div class="plan-actions"><button type="button" class="btn primary" data-plan="approve" data-handrail="btn_plan_approve">Do these ${plan.steps.length}</button><button type="button" class="btn ghost" data-plan="cancel" data-handrail="btn_plan_cancel">Discard plan</button></div>`;
    this.box.dataset.plan = plan.planId;
    this.box.innerHTML = `<h3 class="plan-title">${esc(plan.title)}</h3><p class="plan-lede">Nothing happens until you press the button. This plan cannot sign anything.</p><ol>${items}</ol>${state}${buttons}<p class="plan-back"><a href="#assistant">Back to the chat</a></p>`;
    if (!plan.approved && this.shown !== plan.planId) {
      this.shown = plan.planId;
      this.box.scrollIntoView?.({ block: "center", behavior: "instant" });
    }
  }

  /**
   * Handle the card's two buttons. approve() is only ever reached from here.
   *
   * :param event: The click event.
   */
  onClick(event) {
    const button = event.target.closest("button[data-plan]");
    if (!button || !event.isTrusted) {
      return;
    }
    const planId = this.box.dataset.plan;
    if (button.dataset.plan === "approve") {
      this.page.approvePlan(planId);
    } else {
      this.page.cancelPlan();
    }
  }
}
