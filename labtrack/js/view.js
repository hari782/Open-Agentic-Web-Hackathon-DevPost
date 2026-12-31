import { App } from "./app.js";
import { esc } from "./html.js";
import { ProjectViews } from "./view-projects.js";
import { ProjectView } from "./view-project.js";
import { LabViews } from "./view-lab.js";

/**
 * Draws the LabTrack page from the page object's state. It never holds its own data: it rebuilds
 * the active screen from App.page.getState() on every change.
 */
export class View {
  /**
   * The screens, in navigation order: [view, label, data-handrail key].
   */
  static NAV = [
    ["overview", "Overview", "nav_overview"],
    ["projects", "Projects", "nav_projects"],
    ["runs", "Runs", "nav_runs"],
    ["inventory", "Inventory", "nav_inventory"],
    ["log", "Activity", "nav_log"],
  ];

  /**
   * Redraw the navigation and the active screen.
   */
  static render() {
    const page = App.page;
    const state = page.getState();
    View.renderNav(state);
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
   * :param page: The LabPage.
   * :return: HTML.
   */
  static screen(state, page) {
    const draft = page.ui.draft;
    switch (state.screen) {
      case "projects": return ProjectViews.projects(state, draft);
      case "project": return ProjectView.html(state, draft);
      case "runs": return LabViews.runs(state, draft);
      case "inventory": return LabViews.inventory(state, draft);
      case "log": return LabViews.log(page.audit());
      default: return ProjectViews.overview(state);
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
    return found ? found[1] : "Project";
  }

  /**
   * Draw the navigation with the active item marked.
   *
   * :param state: The page state.
   */
  static renderNav(state) {
    const active = state.screen === "project" ? "projects" : state.screen;
    document.querySelector("#nav").innerHTML = View.NAV.map(([view, label, key]) => `
      <button type="button" class="nav-item" data-action="nav" data-view="${view}" data-handrail="${key}" ${active === view ? 'aria-current="page"' : ""}>${esc(label)}</button>`).join("");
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
