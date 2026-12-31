import { ProcedureSchema } from "./schema.js";
import { ProcedureSearch } from "./search.js";
import { Gate } from "./resolve.js";
import { Spotlight } from "./spotlight.js";
import { Narrator } from "./narrate.js";
import { Trail } from "./trail.js";
import { LiveChecks } from "./live.js";
import { Walk } from "./walk.js";

/**
 * The guide: turns a plain-words request into a checked, visible walkthrough.
 *
 * The model (or the scripted tour) only picks a procedure. This class does everything
 * else with deterministic code: it asks the gate to approve every step against the live
 * page, points the spotlight at the real control, narrates it, and shows a refusal when a
 * step cannot be proved. It never clicks anything: it only shows. When the person uses the
 * highlighted control, Walk moves on to the next step, and the gate checks that step too.
 */
export class Guide {
  /**
   * :param options: {doc, root, win, getPersona, trailBox, layout, planners, allowUntrusted}.
   *   doc: the validated procedures document.
   *   root: the Document.
   *   win: the window.
   *   getPersona: a function returning the page's current role (page state).
   *   trailBox: the element the step trail draws into.
   *   layout: false in jsdom tests, which have no layout.
   *   planners: {procedureId: planner} for the "Do it for me" button (optional).
   *   allowUntrusted: true only in jsdom tests, where no event is ever trusted.
   */
  constructor(options) {
    this.doc = options.doc;
    this.root = options.root;
    this.win = options.win;
    this.gate = new Gate({ doc: options.doc, root: options.root, getPersona: options.getPersona, layout: options.layout });
    this.spotlight = new Spotlight(options.root, options.win);
    this.narrator = new Narrator(options.root, options.win);
    this.trail = new Trail(options.trailBox, options.root);
    this.planners = options.planners || {};
    this.allowUntrusted = options.allowUntrusted === true;
    // The site's own name, for the sentences the guide says ("LabTrack has no control for ...").
    this.site = typeof options.site === "string" && options.site.trim() ? options.site.trim().slice(0, 40) : "Benchwise";
    this.current = null;
    this.mode = "walk";
    this.shown = "";
    this.page = null;
    this.walk = new Walk(this);
  }

  /**
   * Connect the guide to the running page, so it can follow the person's own clicks.
   *
   * :param page: The BenchPage.
   */
  bind(page) {
    this.page = page;
    this.walk.bind(page);
  }

  /**
   * The step the guide is on.
   *
   * :return: {procedure, step, target} or null.
   */
  currentStep() {
    if (!this.current) {
      return null;
    }
    const procedure = this.doc.procedures[this.current.procedureId];
    const step = procedure.steps[this.current.step - 1];
    return { procedure, step, target: this.doc.targets[step.target] };
  }

  /**
   * Load and validate procedures.json. A file that fails validation is never used.
   *
   * :param url: Where procedures.json lives.
   * :param fetchFn: fetch, or a stand-in in tests.
   * :return: The validated document.
   * :raises Error: When the file is missing or invalid.
   */
  static async load(url, fetchFn = fetch) {
    const response = await fetchFn(url);
    if (!response.ok) {
      throw new Error(`procedures.json answered ${response.status}`);
    }
    const doc = await response.json();
    const check = ProcedureSchema.validate(doc);
    if (!check.ok) {
      throw new Error(`procedures.json is invalid: ${check.errors.join("; ")}`);
    }
    return doc;
  }

  /**
   * Find candidate procedures for a request. Deterministic: the same words give the same
   * list, and an explicitly unsupported word is reported so the page can refuse.
   *
   * :param request: The request in plain words.
   * :return: {candidates, unsupported, experimentId}.
   */
  find(request) {
    return {
      candidates: ProcedureSearch.rank(this.doc, request, 3),
      unsupported: ProcedureSearch.unsupportedTerm(this.doc, request),
      experimentId: ProcedureSearch.experimentId(request),
    };
  }

  /**
   * Refuse a request the site cannot do, visibly, and say what it can do.
   *
   * :param request: The request.
   * :param code: The reason code to show.
   * :return: The refusal.
   */
  refuseRequest(request, code = "unknown-procedure") {
    // Strip the request's own trailing punctuation, so the sentence never ends "..".
    const said = String(request).trim().replace(/[\s.!?…]+$/u, "").slice(0, 80);
    const refusal = {
      ok: false,
      code: code,
      detail: `${this.site} has no control for "${said}". It will not invent one.`,
      list: Object.values(this.doc.procedures).map((procedure) => procedure.title),
      site: this.site,
    };
    this.current = null;
    this.trail.showRefusal(refusal);
    this.spotlight.hide();
    this.narrator.say(`${refusal.detail} It can: ${refusal.list.join(", ")}.`, true);
    return refusal;
  }

  /**
   * Show one step of a procedure: gate it, then point at the real control. The gate runs
   * every time, including when the walkthrough moves on by itself.
   *
   * :param procedureId: A published procedure id.
   * :param step: The 1-based step number.
   * :param key: The key for a keyed control, such as an experiment id.
   * :param extra: {hint, quiet}. hint is one more sentence for the trail. quiet is true for
   *   a re-check after the page redrew, which must not scroll the page.
   * :return: The gate's answer, plus what the person should do.
   */
  showStep(procedureId, step, key = undefined, extra = {}) {
    const answer = this.gate.resolve({ procedureId, step, key });
    this.trail.rememberFocus();
    if (!answer.ok) {
      return this.refuseStep(answer, { procedureId, step, key }, extra);
    }
    const procedure = this.doc.procedures[procedureId];
    this.current = { procedureId, step, key };
    this.mode = "walk";
    const note = [answer.step.effect === "irreversible" ? "This step cannot be undone, so the page will ask you to confirm." : "", extra.hint || ""].filter(Boolean).join(" ");
    this.trail.showProcedure({
      title: procedure.title,
      steps: procedure.steps,
      current: step,
      note: note,
      actions: this.walk.actions.buttons(procedureId, step, answer.step.effect),
    });
    this.trail.restoreFocus();
    this.spotlight.show(answer.element, { scroll: extra.quiet !== true });
    this.narrator.say(`Step ${step} of ${procedure.steps.length}: ${answer.step.say}`);
    return { ...answer, say: answer.step.say, total: procedure.steps.length, title: procedure.title };
  }

  /**
   * Show a refused step. A step that is real but not reachable yet (not on screen, hidden,
   * wrong role, several matches) stays the current step, so the walkthrough carries on as
   * soon as the person gets there. A step that does not exist ends the walkthrough.
   *
   * :param answer: The gate's refusal.
   * :param at: {procedureId, step, key}.
   * :param extra: {hint}.
   * :return: The refusal.
   */
  refuseStep(answer, at, extra) {
    const real = !["unknown-procedure", "unknown-step", "unknown-target"].includes(answer.code);
    this.current = real ? at : null;
    this.mode = "walk";
    const refusal = { ...answer, hint: extra.hint };
    const choices = answer.code === "ambiguous" ? this.choices(answer.step) : [];
    if (choices.length > 0) {
      this.trail.showChoice(refusal, "Which one do you mean?", choices.map((one) => ({ key: one.key, label: one.label })), [{ act: "stop", label: "Close guide" }]);
      this.spotlight.show(choices.map((one) => one.element), { scroll: extra.quiet !== true });
    } else {
      this.trail.showRefusal(refusal, real ? this.walk.actions.refusedButtons() : []);
      this.trail.restoreFocus();
      this.spotlight.hide();
    }
    this.narrator.say(`Refused. ${answer.detail}`, true);
    return answer;
  }

  /**
   * The controls an ambiguous keyed step could mean, each with a readable label.
   *
   * :param step: The step.
   * :return: [{key, label, element}].
   */
  choices(step) {
    const target = this.doc.targets[step.target];
    if (!target.keyed) {
      return [];
    }
    return LiveChecks.find(this.root, step.target, target, undefined)
      .filter((element) => element.dataset.handrailKey)
      .map((element) => {
        const heading = element.closest("[data-experiment]")?.querySelector("h3")?.textContent?.trim();
        return { key: element.dataset.handrailKey, label: heading || element.dataset.handrailKey, element };
      });
  }

  /**
   * Check the current step again after the page redrew. Nothing is scrolled.
   */
  refresh() {
    if (!this.current || this.mode !== "walk") {
      return;
    }
    const { procedureId, step, key } = this.current;
    this.showStep(procedureId, step, key, { quiet: true });
  }

  /**
   * End a walkthrough that reached its last step.
   *
   * :param procedure: The procedure that was finished.
   */
  finish(procedure) {
    this.current = null;
    this.mode = "walk";
    this.spotlight.hide();
    this.trail.showDone(procedure.title, "That was the last step. Everything you did was checked by the page.", [{ act: "stop", label: "Close guide" }]);
    this.narrator.say(`Finished: ${procedure.title}.`);
  }

  /**
   * Stop guiding and clear everything.
   */
  stop() {
    this.walk.armed = null;
    this.walk.cancel();
    this.spotlight.hide();
    this.trail.clear();
    this.current = null;
    this.mode = "walk";
    this.narrator.reset();
  }
}
