import { LabStore } from "./lab.js";

/**
 * The running LabTrack page. One instance exists per page load (App.page). The page's buttons
 * and an assistant's actions both call its methods, so they share one state and one set of
 * rules. It offers the small surface the shared HANDRAIL guide needs from a page: getState,
 * audit, openView, togglePanel, onChange, ui.view and ui.panel.
 */
export class LabPage {
  static VIEWS = ["overview", "projects", "project", "runs", "inventory", "log"];
  static PANELS = ["new-project", "new-protocol", "new-run", "add-sample", "comment"];

  /**
   * :param doc: The page's document, or null in a Node test.
   * :param store: The lab store.
   */
  constructor(doc, store = new LabStore()) {
    this.doc = doc;
    this.store = store;
    this.listeners = new Set();
    this.ui = LabPage.freshUi();
    this.guide = null;
  }

  /**
   * Fresh view state.
   *
   * :return: The UI state object.
   */
  static freshUi() {
    return { view: "overview", projectId: null, panel: null, draft: {} };
  }

  /**
   * Show a screen. The project screen needs an existing project id.
   *
   * :param view: One of LabPage.VIEWS.
   * :param projectId: The project to open, for the project screen.
   * :return: {ok: true, view} or a refusal.
   */
  openView(view, projectId = null) {
    if (!LabPage.VIEWS.includes(view)) {
      return { ok: false, reason: "That screen does not exist.", field: "view" };
    }
    if (view === "project") {
      if (!this.store.projects.some((one) => one.id === projectId)) {
        return { ok: false, reason: "That project does not exist.", field: "projectId" };
      }
      this.ui.projectId = projectId;
    }
    this.ui.view = view;
    this.ui.panel = null;
    this.changed();
    return { ok: true, view };
  }

  /**
   * Open or close an inline panel. Opening the same panel again closes it.
   *
   * :param panel: One of LabPage.PANELS, or null to close.
   * :return: {ok: true, panel} or a refusal.
   */
  togglePanel(panel) {
    if (panel !== null && !LabPage.PANELS.includes(panel)) {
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
   * Attach the guide. Called once at page start in a browser.
   *
   * :param guide: The Guide.
   */
  attachGuide(guide) {
    this.guide = guide;
  }

  /**
   * The state the page shows and a model reads: plain JSON copies.
   *
   * :return: The state.
   */
  getState() {
    const state = this.store.getState();
    state.screen = this.ui.view;
    state.openProjectId = this.ui.projectId;
    state.openPanel = this.ui.panel;
    return state;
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
   * Put the demo data back.
   *
   * :return: {ok: true}.
   */
  resetDemo() {
    this.ui = LabPage.freshUi();
    return this.settle(this.store.reset());
  }

  /**
   * A private copy of the visitor's data and screen, for the scripted tour.
   *
   * :return: An opaque snapshot for restoreSnapshot().
   */
  takeSnapshot() {
    return { store: this.store.snapshot(), ui: structuredClone(this.ui) };
  }

  /**
   * Put the visitor's data and screen back exactly as they were.
   *
   * :param snapshot: A value from takeSnapshot().
   * :return: {ok: true}.
   */
  restoreSnapshot(snapshot) {
    this.store.restore(snapshot.store);
    this.ui = structuredClone(snapshot.ui);
    this.changed();
    return { ok: true };
  }
}
