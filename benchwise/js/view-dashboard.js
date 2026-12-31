import { esc, when, statusChip, viaChip } from "./html.js";

/**
 * The dashboard: counts, what needs attention for the current role, recent activity.
 */
export class DashboardView {
  /**
   * Build the dashboard HTML.
   *
   * :param state: The page state.
   * :param audit: The audit trail, oldest first.
   * :return: HTML.
   */
  static html(state, audit) {
    const count = (status) => state.experiments.filter((experiment) => experiment.status === status).length;
    const tiles = [
      ["Notebooks", state.notebooks.length, "nb"],
      ["Experiments", state.experiments.length, "exp"],
      ["Awaiting witness", count("awaiting_witness"), "wait"],
      ["Signed", count("signed"), "sig"],
    ].map(([label, value, kind]) => `
      <div class="tile tilt tile-${kind}"><span class="tile-n" data-count="${value}">${value}</span><span class="tile-l">${esc(label)}</span></div>`).join("");
    const witness = state.persona === "witness";
    const wanted = state.experiments.filter((experiment) => experiment.status === (witness ? "awaiting_witness" : "draft"));
    const rows = wanted.map((experiment) => `
      <li><div><strong>${esc(experiment.id)}</strong> ${esc(experiment.title)} ${statusChip(experiment.status)}</div>
      <button type="button" class="btn small" data-action="open-experiment" data-handrail="btn_open_experiment" data-handrail-key="${esc(experiment.id)}">Open</button></li>`).join("");
    const recent = audit.slice(-5).reverse().map((line) => `
      <li><span class="when">${esc(when(line.at))}</span> <strong>${esc(line.actor)}</strong> ${viaChip(line.via)} ${esc(line.detail)}</li>`).join("");
    return `
    <div class="tiles">${tiles}</div>
    <div class="two">
      <section class="panel tilt" aria-labelledby="att-h">
        <h3 id="att-h">${witness ? "Waiting for your signature" : "Your drafts"}</h3>
        <ul class="rows">${rows || `<li class="empty">${witness ? "Nothing is waiting for a witness right now." : "No drafts. Create an experiment to start."}</li>`}</ul>
      </section>
      <section class="panel tilt" aria-labelledby="rec-h">
        <h3 id="rec-h">Recent activity</h3>
        <ul class="feed">${recent}</ul>
      </section>
    </div>`;
  }
}
