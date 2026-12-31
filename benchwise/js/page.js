import { NotebookStore } from "./notebook.js";

/**
 * The running Benchwise page.
 *
 * One instance exists per page load (App.page). The page's own buttons and the
 * assistant's actions both call its methods, so a person and the assistant follow
 * one set of rules and share one state (site_actions.md: "do not create a second
 * one: it would have its own, separate state").
 *
 * Methods return the store's result: {ok: true, ...} or {ok: false, reason, field}.
 * They never throw on bad input.
 */
export class BenchPage {
  /**
   * :param doc: The page's document, or null in a Node test.
   * :param store: The notebook store.
   */
  constructor(doc, store = new NotebookStore()) {
    this.doc = doc;
    this.store = store;
    this.listeners = new Set();
    this.ui = BenchPage.freshUi();
    this.guide = null;
  }

  /**
   * The views the page can show. nav_* buttons switch between them.
   */
  static VIEWS = ["dashboard", "notebooks", "experiments", "experiment", "plates", "audit"];

  /**
   * The inline panels that can be open (hidden until a button opens them).
   */
  static PANELS = ["new-notebook", "new-experiment", "log-entry", "metadata"];

  /**
   * Fresh view state: which view, which experiment, which panel, typed drafts.
   *
   * :return: The UI state object.
   */
  static freshUi() {
    return { view: "dashboard", experimentId: null, panel: null, plate: 1, sampleId: null, draft: {} };
  }

  /**
   * Show a view. The experiment view needs an existing experiment id.
   *
   * :param view: One of BenchPage.VIEWS.
   * :param experimentId: The experiment to open, for the experiment view.
   * :return: {ok: true, view} or a refusal.
   */
  openView(view, experimentId = null) {
    if (!BenchPage.VIEWS.includes(view)) {
      return { ok: false, reason: "That screen does not exist.", field: "view" };
    }
    if (view === "experiment") {
      if (!this.store.experiment(experimentId)) {
        return { ok: false, reason: "That experiment does not exist.", field: "experimentId" };
      }
      this.ui.experimentId = experimentId;
    }
    this.ui.view = view;
    this.ui.panel = null;
    this.changed();
    return { ok: true, view: view };
  }

  /**
   * Open or close an inline panel. Opening the same panel again closes it.
   *
   * :param panel: One of BenchPage.PANELS, or null to close.
   * :return: {ok: true, panel} or a refusal.
   */
  togglePanel(panel) {
    if (panel !== null && !BenchPage.PANELS.includes(panel)) {
      return { ok: false, reason: "That panel does not exist.", field: "panel" };
    }
    this.ui.panel = this.ui.panel === panel ? null : panel;
    this.changed();
    return { ok: true, panel: this.ui.panel };
  }

  /**
   * Remember what the person typed, so a redraw does not erase it.
   *
   * :param key: The field key.
   * :param value: The text.
   */
  setDraft(key, value) {
    this.ui.draft[key] = String(value);
  }

  /**
   * Forget every typed draft, after a save.
   */
  clearDraft() {
    this.ui.draft = {};
  }

  /**
   * Call a function after every change, so the view can redraw.
   *
   * :param listener: A function with no arguments.
   * :return: A function that removes the listener.
   */
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Tell the listeners the state changed.
   */
  changed() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /**
   * Run a store operation, and tell listeners when it changed something.
   *
   * :param result: What the store returned.
   * :return: The same result.
   */
  settle(result) {
    if (result.ok) {
      this.changed();
    }
    return result;
  }

  /**
   * Attach the guide. Called once at page start in a browser, after the page exists.
   *
   * :param guide: The Guide.
   */
  attachGuide(guide) {
    this.guide = guide;
  }

  /**
   * The state the page shows and the model reads: plain JSON copies.
   *
   * :return: The state.
   */
  getState() {
    const state = this.store.getState();
    state.screen = this.ui.view;
    state.openExperimentId = this.ui.experimentId;
    state.openPanel = this.ui.panel;
    state.plan = this.planSummary();
    return state;
  }

  /**
   * What the assistant may know about the plan on the preview card: whether the visitor has
   * pressed its button yet, and how far it has got. This is how the assistant learns that the
   * visitor approved. It never includes the approval itself, which only the card can create.
   *
   * :return: {planId, title, approved, cancelled, done, total, failure} or null.
   */
  planSummary() {
    const plan = this.plans ? this.plans.view() : null;
    if (!plan) {
      return null;
    }
    return {
      planId: plan.planId,
      title: plan.title,
      approved: plan.approved,
      cancelled: plan.cancelled,
      done: plan.steps.filter((step) => step.done).length,
      total: plan.steps.length,
      failure: plan.failure,
    };
  }

  /**
   * The full plate records, read-only, for the plates screen and the metadata picker.
   * Copies, so a caller cannot change the store.
   *
   * :return: The plates, each with well groups and samples.
   */
  plates() {
    return this.store.plates.map((plate) => ({
      ...plate,
      wellGroups: plate.wellGroups.map((group) => ({
        ...group,
        samples: group.samples.map((sample) => ({ ...sample, metadata: { ...sample.metadata } })),
      })),
    }));
  }

  /**
   * The whole audit trail, oldest first.
   *
   * :return: A copy.
   */
  audit() {
    return this.store.audit();
  }

  /**
   * Find candidate procedures for a request. Read-only and deterministic.
   *
   * :param request: The visitor's request in plain words.
   * :return: {ok, candidates, unsupported, experimentId} or a refusal when no guide is attached.
   */
  findProcedure(request) {
    if (!this.guide) {
      return { ok: false, reason: "The guide is not ready yet." };
    }
    if (typeof request !== "string" || request.trim().length < 2 || request.length > 400) {
      return { ok: false, reason: "Give the request in 2 to 400 characters.", field: "request" };
    }
    const found = this.guide.find(request);
    if (found.unsupported || found.candidates.length === 0) {
      const refusal = this.guide.refuseRequest(request, "unknown-procedure");
      return { ok: true, candidates: [], refused: true, code: refusal.code, reason: refusal.detail, canDo: refusal.list };
    }
    return { ok: true, candidates: found.candidates, experimentId: found.experimentId, refused: false };
  }

  /**
   * Show one step of a published procedure. The gate checks it against the live page
   * first. This only points at a control; it never clicks one.
   *
   * :param args: {procedureId, step, key}.
   * :return: {ok: true, say, step, total} or {ok: false, code, reason}.
   */
  showStep(args) {
    if (!this.guide) {
      return { ok: false, reason: "The guide is not ready yet." };
    }
    const answer = this.guide.showStep(args?.procedureId, args?.step, args?.key);
    if (!answer.ok) {
      return { ok: false, code: answer.code, reason: answer.detail };
    }
    return { ok: true, say: answer.say, step: answer.number, total: answer.total, title: answer.title, effect: answer.step.effect };
  }

  /**
   * Switch the persona. Only the page's own switch calls this. No assistant action does,
   * so the model can never choose who it is acting as.
   *
   * :param persona: "scientist" or "witness".
   * :return: {ok: true, persona} or a refusal.
   */
  setPersona(persona) {
    return this.settle(this.store.setPersona(persona));
  }

  /**
   * Put the demo data back, as on first load.
   *
   * :return: {ok: true}.
   */
  resetDemo() {
    this.ui = BenchPage.freshUi();
    return this.settle(this.store.reset());
  }

  /**
   * Save the visitor's whole notebook, screen and pending plan, for the scripted tour.
   *
   * :return: An opaque snapshot for restoreSnapshot().
   */
  takeSnapshot() {
    return { store: this.store.snapshot(), ui: structuredClone(this.ui), plans: this.plans ? this.plans.save() : null };
  }

  /**
   * Put the visitor's notebook, screen and pending plan back exactly as they were.
   *
   * :param snapshot: A value from takeSnapshot().
   * :return: {ok: true}.
   */
  restoreSnapshot(snapshot) {
    this.store.restore(snapshot.store);
    this.ui = structuredClone(snapshot.ui);
    if (snapshot.plans && this.plans) {
      this.plans.load(snapshot.plans);
    }
    this.changed();
    return { ok: true };
  }

  /**
   * Create a notebook.
   *
   * :param args: {title, project}.
   * :param via: "person" or "agent".
   * :return: The store's result.
   */
  createNotebook(args, via = "person") {
    return this.settle(this.store.createNotebook(args, via));
  }

  /**
   * Create an experiment.
   *
   * :param args: {notebookId, title}.
   * :param via: "person" or "agent".
   * :return: The store's result.
   */
  createExperiment(args, via = "person") {
    return this.settle(this.store.createExperiment(args, via));
  }

  /**
   * Log an assay entry.
   *
   * :param args: {experimentId, plate, readout, notes}.
   * :param via: "person" or "agent".
   * :return: The store's result.
   */
  saveEntry(args, via = "person") {
    return this.settle(this.store.saveEntry(args, via));
  }

  /**
   * Attach plate sample metadata to an entry.
   *
   * :param args: {experimentId, entryId, sampleId}.
   * :param via: "person" or "agent".
   * :return: The store's result.
   */
  attachMetadata(args, via = "person") {
    return this.settle(this.store.attachMetadata(args, via));
  }

  /**
   * Send an experiment to the witness.
   *
   * :param args: {experimentId}.
   * :param via: "person" or "agent".
   * :return: The store's result.
   */
  requestWitness(args, via = "person") {
    return this.settle(this.store.requestWitness(args, via));
  }

  /**
   * The read-only check the sign-off dialog runs before it opens.
   *
   * :param args: {experimentId, expectedVersion}.
   * :return: The store's result.
   */
  checkSignOff(args) {
    return this.store.checkSignOff(args);
  }

  /**
   * Sign as the witness. Cannot be undone.
   *
   * :param args: {experimentId, expectedVersion}.
   * :param via: "person" or "agent".
   * :return: The store's result.
   */
  signOff(args, via = "person") {
    return this.settle(this.store.witnessSignOff(args, via));
  }
}
