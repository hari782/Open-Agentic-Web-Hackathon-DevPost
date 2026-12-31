import { esc, field, select } from "./html.js";

/**
 * The notebooks screen: every notebook, with the inline "new notebook" and "new
 * experiment" panels. Every control carries a data-handrail mark so the guide can point
 * at it, and every action runs through a BenchPage method.
 */
export class NotebooksView {
  /**
   * Build the notebooks screen.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :return: HTML.
   */
  static html(state, draft) {
    const cards = state.notebooks.map((notebook) => {
      const count = state.experiments.filter((experiment) => experiment.notebookId === notebook.id).length;
      return `
      <article class="card tilt" data-notebook="${esc(notebook.id)}">
        <div class="card-top"><span class="dot"></span><span class="meta">${esc(notebook.project)}</span></div>
        <h3>${esc(notebook.title)}</h3>
        <p class="meta">${count} experiment${count === 1 ? "" : "s"}</p>
        <button type="button" class="btn small" data-action="pick-notebook" data-handrail="btn_pick_notebook" data-handrail-key="${esc(notebook.id)}">Use this notebook</button>
      </article>`;
    }).join("");
    return `
    <div class="toolbar">
      <button type="button" class="btn" data-action="open-panel" data-panel="new-notebook" data-handrail="btn_new_notebook">New notebook</button>
      <button type="button" class="btn primary" data-action="open-panel" data-panel="new-experiment" data-handrail="btn_new_experiment">New experiment</button>
    </div>
    ${NotebooksView.panels(state, draft)}
    <div class="cards">${cards}</div>`;
  }

  /**
   * Build the two inline forms. Only the open one is shown.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :return: HTML.
   */
  static panels(state, draft) {
    const nb = state.openPanel === "new-notebook";
    const ex = state.openPanel === "new-experiment";
    const options = state.notebooks.map((notebook) => [notebook.id, notebook.title]);
    return `
    <form class="panel form" data-form="new-notebook" ${nb ? "" : "hidden"} aria-label="New notebook">
      <h3>New notebook</h3>
      ${field({ id: "nb-title", label: "Notebook title", key: "nbTitle", handrail: "fld_notebook_title", value: draft.nbTitle || "", field: "title" })}
      ${field({ id: "nb-project", label: "Project", key: "nbProject", handrail: "fld_notebook_project", value: draft.nbProject || "", field: "project" })}
      <div class="row"><button type="submit" class="btn primary" data-handrail="btn_create_notebook" data-effect="write">Create notebook</button>
      <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
      <p class="form-error" role="alert" data-error></p>
    </form>
    <form class="panel form" data-form="new-experiment" ${ex ? "" : "hidden"} aria-label="New experiment">
      <h3>New experiment</h3>
      ${select({ id: "ex-notebook", label: "Notebook", key: "exNotebook", handrail: "fld_experiment_notebook", value: draft.exNotebook || options[0]?.[0], field: "notebookId", options })}
      ${field({ id: "ex-title", label: "Experiment title", key: "exTitle", handrail: "fld_experiment_title", value: draft.exTitle || "", field: "title" })}
      <div class="row"><button type="submit" class="btn primary" data-handrail="btn_create_experiment" data-effect="write">Create experiment</button>
      <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
      <p class="form-error" role="alert" data-error></p>
    </form>`;
  }
}
