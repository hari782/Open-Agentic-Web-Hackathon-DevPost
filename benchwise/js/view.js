import { App } from "./app.js";
import { esc } from "./html.js";
import { DashboardView } from "./view-dashboard.js";
import { NotebooksView } from "./view-notebooks.js";
import { ExperimentsView } from "./view-experiments.js";
import { ExperimentView } from "./view-experiment.js";
import { PlatesView } from "./view-plates.js";
import { AuditView } from "./view-audit.js";

/**
 * Draws the Benchwise page from the page object's state.
 *
 * The view never holds its own data. It rebuilds the active screen from
 * App.page.getState() on every change, and keeps what the person is typing in the page
 * object's draft so a redraw never erases it.
 */
export class View {
  /**
   * The screens, in navigation order: [view, label, data-handrail key].
   */
  static NAV = [
    ["dashboard", "Dashboard", "nav_dashboard"],
    ["notebooks", "Notebooks", "nav_notebooks"],
    ["experiments", "Experiments", "nav_experiments"],
    ["plates", "Plates", "nav_plates"],
    ["audit", "Audit trail", "nav_audit"],
  ];

  /**
   * Redraw the navigation, the role switch and the active screen.
   */
  static render() {
    const page = App.page;
    const state = page.getState();
    View.renderNav(state);
    View.renderPersona(state);
    const root = document.querySelector("#screen");
    root.innerHTML = View.screen(state, page);
    root.dataset.screen = state.screen;
    document.querySelector("#screen-title").textContent = View.title(state);
    document.dispatchEvent(new CustomEvent("handrail:rendered", { detail: { screen: state.screen } }));
  }

  /**
   * Build the HTML for the active screen.
   *
   * :param state: The page state.
   * :param page: The BenchPage.
   * :return: HTML.
   */
  static screen(state, page) {
    const draft = page.ui.draft;
    switch (state.screen) {
      case "notebooks": return NotebooksView.html(state, draft);
      case "experiments": return ExperimentsView.html(state);
      case "experiment": return ExperimentView.html(state, draft, page.plates());
      case "plates": return PlatesView.html(page.plates());
      case "audit": return AuditView.html(page.audit());
      default: return DashboardView.html(state, page.audit());
    }
  }

  /**
   * The heading of the active screen.
   *
   * :param state: The page state.
   * :return: A short title.
   */
  static title(state) {
    const found = View.NAV.find(([view]) => view === state.screen);
    if (found) {
      return found[1];
    }
    return state.screen === "experiment" ? "Experiment" : "Benchwise";
  }

  /**
   * Draw the navigation with the active item marked.
   *
   * :param state: The page state.
   */
  static renderNav(state) {
    const active = state.screen === "experiment" ? "experiments" : state.screen;
    document.querySelector("#nav").innerHTML = View.NAV.map(([view, label, key]) => `
      <button type="button" class="nav-item" data-action="nav" data-view="${view}" data-handrail="${key}" ${active === view ? 'aria-current="page"' : ""}>${esc(label)}</button>`).join("");
  }

  /**
   * Show which role is active.
   *
   * :param state: The page state.
   */
  static renderPersona(state) {
    for (const persona of ["scientist", "witness"]) {
      document.querySelector(`#persona-${persona}`).setAttribute("aria-pressed", String(state.persona === persona));
    }
    document.body.dataset.persona = state.persona;
  }

  /**
   * Tell screen readers what happened.
   *
   * :param text: A sentence.
   */
  static announce(text) {
    const node = document.querySelector("#status");
    node.textContent = "";
    window.setTimeout(() => {
      node.textContent = text;
    }, 30);
  }
}
