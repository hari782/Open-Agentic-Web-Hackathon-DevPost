import { esc, statusChip } from "./html.js";

/**
 * The experiments list: every experiment with its status and an Open button.
 */
export class ExperimentsView {
  /**
   * Build the experiments screen.
   *
   * :param state: The page state.
   * :return: HTML.
   */
  static html(state) {
    const cards = state.experiments.map((experiment) => {
      const notebook = state.notebooks.find((candidate) => candidate.id === experiment.notebookId);
      return `
      <article class="card tilt" data-experiment="${esc(experiment.id)}">
        <div class="card-top">${statusChip(experiment.status)}<span class="meta">v${experiment.version}</span></div>
        <h3>${esc(experiment.id)} · ${esc(experiment.title)}</h3>
        <p class="meta">${esc(notebook ? notebook.title : "")} · ${experiment.entries.length} entr${experiment.entries.length === 1 ? "y" : "ies"}</p>
        <button type="button" class="btn small" data-action="open-experiment" data-handrail="btn_open_experiment" data-handrail-key="${esc(experiment.id)}">Open</button>
      </article>`;
    }).join("");
    return `<div class="cards">${cards || '<p class="empty">No experiments yet. Create one from Notebooks.</p>'}</div>`;
  }
}
