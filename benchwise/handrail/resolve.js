import { LiveChecks } from "./live.js";

/**
 * The No-Invented-Step Gate.
 *
 * A model may propose "procedure X, step N, for key K". It can never name a CSS selector.
 * Before anything is shown to a person, this gate checks the proposal against the LIVE page
 * with plain deterministic code. Anything it cannot prove is refused, with a reason code
 * the page shows on screen.
 *
 * LLMs explain; JavaScript decides.
 *
 * Safety properties (each has a test that goes red if the check is deleted):
 *   - The persona comes from getPersona(), page state. resolve() takes no persona argument,
 *     so a manipulated model cannot claim to be the witness.
 *   - A step's declared effect must equal the page's own data-effect mark on the control,
 *     so a forged procedure cannot downgrade "irreversible" to "write".
 */
export class Gate {
  static CODES = ["unknown-procedure", "unknown-step", "unknown-target", "not-on-page", "ambiguous", "not-available", "effect-mismatch", "wrong-persona"];

  /**
   * :param options: {doc, root, getPersona, layout}.
   *   doc: the validated procedures document.
   *   root: the Document to look in.
   *   getPersona: a function returning "scientist" or "witness" from page state.
   *   layout: true in a browser; false in jsdom tests, which have no layout.
   */
  constructor(options) {
    this.doc = options.doc;
    this.root = options.root;
    this.getPersona = options.getPersona;
    this.layout = options.layout !== false;
  }

  /**
   * Refuse with a code.
   *
   * :param code: One of Gate.CODES.
   * :param detail: A sentence for the person.
   * :param extra: Extra fields, such as the step.
   * :return: {ok: false, code, detail, ...extra}.
   */
  static refuse(code, detail, extra = {}) {
    return { ok: false, code: code, detail: detail, ...extra };
  }

  /**
   * Check one proposed step against the live page.
   *
   * :param proposal: {procedureId, step (1-based), key (optional)}.
   * :return: {ok: true, element, step, target, procedureId, number} or a refusal.
   */
  resolve(proposal) {
    const procedureId = proposal?.procedureId;
    const procedure = typeof procedureId === "string" && Object.hasOwn(this.doc.procedures, procedureId) ? this.doc.procedures[procedureId] : null;
    if (!procedure) {
      return Gate.refuse("unknown-procedure", `There is no published procedure called "${String(procedureId).slice(0, 40)}". Published: ${Object.keys(this.doc.procedures).join(", ")}.`);
    }
    const number = proposal.step;
    if (!Number.isInteger(number) || number < 1 || number > procedure.steps.length) {
      return Gate.refuse("unknown-step", `${procedure.title} has ${procedure.steps.length} steps. There is no step ${String(number).slice(0, 12)}.`);
    }
    const step = procedure.steps[number - 1];
    const target = Object.hasOwn(this.doc.targets, step.target) ? this.doc.targets[step.target] : null;
    if (!target) {
      return Gate.refuse("unknown-target", "That step names a control the site never published.", { step });
    }
    return this.checkLive({ step, target, number, procedureId, key: proposal.key });
  }

  /**
   * The checks that need the live page: present, unique, usable, honest effect, right role.
   *
   * :param context: The resolved step and target, plus the proposed key.
   * :return: A success or a refusal.
   */
  checkLive(context) {
    const { step, target, number, procedureId, key } = context;
    const matches = LiveChecks.find(this.root, step.target, target, key);
    const label = target.label;
    if (matches.length === 0) {
      const hint = number > 1 ? " Finish the previous step first." : "";
      return Gate.refuse("not-on-page", `"${label}" is not on screen right now.${hint}`, { step });
    }
    if (matches.length > 1) {
      return Gate.refuse("ambiguous", `More than one control matches "${label}". Say which one you mean.`, { step });
    }
    const element = matches[0];
    const unusable = LiveChecks.unusable(this.root, element, this.layout);
    if (unusable) {
      return Gate.refuse("not-available", `"${label}" is there but ${unusable}.`, { step });
    }
    const actual = element.dataset.effect || "ui";
    if (step.effect !== actual) {
      return Gate.refuse("effect-mismatch", `The procedure says "${label}" is "${step.effect}" but the page marks it "${actual}". Refused so a risky step cannot be disguised.`, { step });
    }
    const persona = this.getPersona();
    if (step.persona !== "any" && step.persona !== persona) {
      return Gate.refuse("wrong-persona", `This step is for the ${step.persona}. You are the ${persona}.`, { step });
    }
    return { ok: true, element, step, target, procedureId, number };
  }
}
