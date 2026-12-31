import { WalkActions } from "./walk-actions.js";

/**
 * Walk: moves the guide from one step to the next.
 *
 * The guide only SHOWS. Walk watches the person use the highlighted control, then asks the
 * guide to show the next step, and the guide asks the gate again. So the gate runs on every
 * step, whether the walkthrough began from a Procedure Link, the assistant's show_step or
 * the scripted tour.
 *
 * What counts as "done" for a step:
 *   - a "ui" step (opens a screen, picks a field): a real click or change on that control;
 *   - a "write" step: a real click AND the audit trail grew, so a Save the page refused
 *     (an empty readout) does not move the guide on;
 *   - an "irreversible" step: the audit trail grew, which only happens after the person
 *     confirmed the page's own dialog.
 * Only trusted events (a real person) count. A script's synthetic click never advances it.
 */
export class Walk {
  static TYPING_MS = 700;
  static IRREVERSIBLE_MS = 120000;

  /**
   * :param guide: The Guide this walk drives.
   */
  constructor(guide) {
    this.guide = guide;
    this.page = null;
    this.armed = null;
    this.queued = false;
    this.typing = 0;
    this.actions = new WalkActions(this);
  }

  /**
   * Start listening. Called once, after the page exists.
   *
   * :param page: The BenchPage.
   */
  bind(page) {
    this.page = page;
    const root = this.guide.root;
    root.addEventListener("click", (event) => this.onClick(event), true);
    root.addEventListener("submit", (event) => this.onSubmit(event), true);
    root.addEventListener("change", (event) => this.onField(event, false), true);
    root.addEventListener("input", (event) => this.onField(event, true), true);
    page.onChange(() => this.queue());
    this.guide.trail.onAction((act, values, data) => this.actions.run(act, values, data));
  }

  /**
   * Whether an event came from a real person.
   *
   * :param event: A DOM event.
   * :return: True for a trusted event (or any event, in a jsdom test that allows it).
   */
  trusted(event) {
    return event.isTrusted === true || this.guide.allowUntrusted === true;
  }

  /**
   * Find out whether an event hit the control of the current step, or of a LATER step of
   * the same procedure (a person who types a readout and presses Save at once has done
   * both steps; the guide must not stay stuck on the readout).
   *
   * :param event: A DOM event.
   * :param field: True to look for a form field, false for a button or link.
   * :return: {element, number} (the step number that control belongs to), or null.
   */
  hit(event, field) {
    const here = this.guide.currentStep();
    if (!here || this.guide.mode !== "walk" || !this.trusted(event)) {
      return null;
    }
    const element = event.target && event.target.closest ? event.target.closest("[data-handrail]") : null;
    if (!element || element.matches("input, select, textarea") !== field) {
      return null;
    }
    const steps = here.procedure.steps;
    for (let number = this.guide.current.step; number <= steps.length; number += 1) {
      const target = this.guide.doc.targets[steps[number - 1].target];
      if (steps[number - 1].target !== element.dataset.handrail || target.interactive === false) {
        continue;
      }
      const key = this.guide.current.key;
      if (target.keyed && key && element.dataset.handrailKey !== key) {
        return null;
      }
      return { element, number };
    }
    return null;
  }

  /**
   * A real click on the highlighted button or link.
   *
   * :param event: The click event, seen before the page's own handler.
   */
  onClick(event) {
    const found = this.hit(event, false);
    if (found) {
      const effect = this.guide.doc.procedures[this.guide.current.procedureId].steps[found.number - 1].effect;
      this.arm(effect, found.number, found.element.dataset.handrailKey);
    }
  }

  /**
   * A real form submit (the Save button, or Enter in a field). Implicit submission by the
   * keyboard has no click on the button, so it is watched here. Moving the guide on is
   * harmless: it changes no data, and the "write" rule still requires the audit trail to
   * have grown. (Browsers may mark a script's requestSubmit() as trusted; that is why the
   * data check, not the event, is what makes a Save count.)
   *
   * :param event: The submit event, seen before the page's own handler.
   */
  onSubmit(event) {
    const here = this.guide.currentStep();
    if (!here || this.guide.mode !== "walk" || !this.trusted(event) || !event.target.querySelector) {
      return;
    }
    const steps = here.procedure.steps;
    for (let number = this.guide.current.step; number <= steps.length; number += 1) {
      const button = event.target.querySelector(`[data-handrail="${steps[number - 1].target}"]`);
      if (button && button.type === "submit") {
        this.arm(steps[number - 1].effect, number, undefined);
        return;
      }
    }
  }

  /**
   * A real pick or typing in the highlighted field. A pick counts at once. Typing counts
   * after a short pause with something in the box.
   *
   * :param event: The change or input event.
   * :param typing: True for an input event.
   */
  onField(event, typing) {
    const found = this.hit(event, true);
    if (!found) {
      return;
    }
    this.cancel();
    if (!typing || found.element.tagName === "SELECT") {
      this.arm("ui", found.number, undefined);
      return;
    }
    if (String(found.element.value).trim() === "") {
      return;
    }
    const { procedureId, step } = this.guide.current;
    this.typing = this.guide.win.setTimeout(() => {
      this.typing = 0;
      const now = this.guide.current;
      if (now && now.procedureId === procedureId && now.step === step) {
        this.arm("ui", found.number, undefined);
      }
    }, Walk.TYPING_MS);
  }

  /**
   * Remember that the person used a step's control, then look once the page has finished
   * handling the event.
   *
   * :param effect: The step's effect.
   * :param number: The step the control belongs to.
   * :param key: The key of the control that was used, if it was a keyed one.
   */
  arm(effect, number, key) {
    const current = this.guide.current;
    current.step = number;
    this.armed = { procedureId: current.procedureId, step: number, effect, key: key ?? current.key, before: this.page.audit().length, at: Date.now() };
    this.queue();
  }

  /**
   * Cancel a pending typing pause.
   */
  cancel() {
    this.guide.win.clearTimeout(this.typing);
    this.typing = 0;
  }

  /**
   * Look at the page once, after the current event and any redraws have finished.
   */
  queue() {
    if (this.queued) {
      return;
    }
    this.queued = true;
    this.guide.win.setTimeout(() => {
      this.queued = false;
      this.tick();
    }, 0);
  }

  /**
   * Decide what the page's last change means for the walkthrough.
   */
  tick() {
    if (this.armed && this.settle()) {
      return;
    }
    if (this.guide.current && this.guide.mode === "walk") {
      this.guide.refresh();
    }
  }

  /**
   * Move on if the armed step really happened.
   *
   * :return: True when the guide moved on.
   */
  settle() {
    const armed = this.armed;
    const current = this.guide.current;
    if (!current || current.procedureId !== armed.procedureId || current.step !== armed.step) {
      this.armed = null;
      return false;
    }
    const saved = this.page.audit().length > armed.before;
    if (armed.effect === "ui" || saved) {
      this.armed = null;
      this.advance(armed.key);
      return true;
    }
    if (armed.effect === "write" || Date.now() - armed.at > Walk.IRREVERSIBLE_MS) {
      this.armed = null;
    }
    return false;
  }

  /**
   * Show the next step, which the gate checks like any other, or finish.
   *
   * :param key: The key chosen so far, if any.
   */
  advance(key) {
    const current = this.guide.current;
    const procedure = this.guide.doc.procedures[current.procedureId];
    this.cancel();
    if (current.step >= procedure.steps.length) {
      this.guide.finish(procedure);
      return;
    }
    this.guide.showStep(current.procedureId, current.step + 1, key ?? current.key);
  }
}

