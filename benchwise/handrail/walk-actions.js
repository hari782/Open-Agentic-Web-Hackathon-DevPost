import { Reveal } from "./reveal.js";

/**
 * The trail's buttons: Next, Show me, Do it for me and the "which one?" choices.
 *
 * Every button here only moves the guide, brings up a screen through the page's own
 * switches, or PROPOSES a plan. None of them clicks, types, saves or approves anything. A
 * plan still needs a real click on the page's own preview card, and it can never sign.
 */
export class WalkActions {
  /**
   * :param walk: The Walk these buttons belong to.
   */
  constructor(walk) {
    this.walk = walk;
  }

  /**
   * The guide this belongs to.
   *
   * :return: The Guide.
   */
  get guide() {
    return this.walk.guide;
  }

  /**
   * The buttons under a step.
   *
   * :param procedureId: The procedure.
   * :param step: The 1-based step number.
   * :param effect: The step's effect.
   * :return: [{act, label, primary}], or none when the guide is not bound to a page.
   */
  buttons(procedureId, step, effect) {
    if (!this.walk.page) {
      return [];
    }
    const total = this.guide.doc.procedures[procedureId].steps.length;
    const list = [];
    if (effect === "ui") {
      list.push({ act: "next", label: step >= total ? "Finish" : "Next", primary: true });
    } else {
      list.push({ act: "next", label: "Skip this step" });
    }
    list.push({ act: "show", label: "Show me" });
    if (this.guide.planners[procedureId]) {
      list.push({ act: "doit", label: "Do it for me" });
    }
    list.push({ act: "stop", label: "Close guide" });
    return list;
  }

  /**
   * The buttons under a refused step that is real but not reachable yet.
   *
   * :return: [{act, label}].
   */
  refusedButtons() {
    if (!this.walk.page) {
      return [];
    }
    const list = [{ act: "show", label: "Show me", primary: true }];
    const current = this.guide.current;
    if (current && this.guide.planners[current.procedureId]) {
      list.push({ act: "doit", label: "Do it for me" });
    }
    list.push({ act: "stop", label: "Close guide" });
    return list;
  }

  /**
   * Handle one of the trail's buttons.
   *
   * :param act: The button's action name.
   * :param values: The "Do it for me" form's values.
   * :param data: The button's data attributes.
   */
  run(act, values, data) {
    const current = this.guide.current;
    if (act === "stop") {
      this.guide.stop();
    } else if (!current) {
      return;
    } else if (act === "next") {
      this.walk.advance(current.key);
    } else if (act === "show") {
      this.show(current);
    } else if (act === "choose") {
      this.guide.showStep(current.procedureId, current.step, data?.hrKey);
    } else if (act === "doit") {
      this.form({}, "");
    } else if (act === "refresh") {
      this.form(values, "");
    } else if (act === "plan") {
      this.plan(values);
    } else if (act === "again") {
      this.guide.showStep(current.procedureId, current.step, current.key);
    }
  }

  /**
   * "Show me": bring up the screen and panel the control lives on, then point at it. This
   * is only what the person's own menu clicks would do. It never types or saves.
   *
   * :param current: The guide's current {procedureId, step, key}.
   */
  show(current) {
    const here = this.guide.currentStep();
    const result = Reveal.apply(this.walk.page, here.target.reveal, current.key);
    this.guide.showStep(current.procedureId, current.step, current.key, result.ok ? {} : { hint: result.reason });
  }

  /**
   * Draw the "Do it for me" form for the current procedure.
   *
   * :param values: What is typed so far.
   * :param error: A reason to show above the button.
   */
  form(values, error) {
    const current = this.guide.current;
    const planner = this.guide.planners[current.procedureId];
    if (!planner) {
      return;
    }
    const spec = planner.form(values, current.key);
    const title = this.guide.doc.procedures[current.procedureId].title;
    this.guide.mode = "form";
    this.guide.trail.rememberFocus();
    this.guide.trail.showForm({
      title: `${title}: do it for me`,
      intro: spec.intro,
      fields: spec.fields,
      submitLabel: "Show me the plan",
      error: error,
      actions: [{ act: "again", label: "Back to the steps" }, { act: "stop", label: "Close guide" }],
    });
    this.guide.trail.restoreFocus();
    this.guide.spotlight.hide();
  }

  /**
   * Turn the form into a plan and show the page's own preview card.
   *
   * :param values: The form's values.
   */
  plan(values) {
    const current = this.guide.current;
    const planner = this.guide.planners[current.procedureId];
    const made = planner.plan(values, current.key);
    if (!made.ok) {
      this.form(values, made.reason);
      return;
    }
    const proposed = this.walk.page.proposeOwnPlan(made.args);
    if (!proposed.ok) {
      this.form(values, proposed.reason);
      return;
    }
    this.guide.stop();
    this.guide.narrator.say(`Plan ready: ${made.args.steps.length} steps. Press the button on the card to approve it. Nothing runs until you do.`);
    this.guide.root.querySelector("#plan-card")?.scrollIntoView?.({ block: "center", behavior: "instant" });
  }
}
