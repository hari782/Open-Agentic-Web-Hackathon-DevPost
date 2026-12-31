import { esc, statusChip, viaChip, when } from "./html.js";
import { ExperimentForms } from "./view-forms.js";

/**
 * One experiment: its entries (with plate metadata three levels deep), the inline forms,
 * and the witness workflow buttons. This is the dense screen the guide helps people
 * through.
 */
export class ExperimentView {
  /**
   * Build the experiment screen.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :param plates: The full plate records (for the metadata picker).
   * :return: HTML.
   */
  static html(state, draft, plates) {
    const experiment = state.experiments.find((candidate) => candidate.id === state.openExperimentId);
    if (!experiment) {
      return `<p class="empty">Pick an experiment from the Experiments screen.</p>`;
    }
    const entries = experiment.entries.map((entry) => ExperimentView.entry(entry)).join("");
    return `
    <div class="exp-head">
      <div><p class="meta">${esc(experiment.id)} · version ${experiment.version}</p><h2>${esc(experiment.title)}</h2></div>
      ${statusChip(experiment.status)}
    </div>
    ${ExperimentView.buttons(experiment, state)}
    ${ExperimentForms.logPanel(state, draft, experiment)}
    ${ExperimentForms.metadataPanel(state, draft, experiment, plates)}
    <h3>Entries</h3>
    <ul class="entries">${entries || '<li class="empty">No entries yet.</li>'}</ul>
    ${ExperimentView.signature(experiment)}`;
  }

  /**
   * Build one entry row, with its metadata if it has any.
   *
   * :param entry: The entry.
   * :return: HTML.
   */
  static entry(entry) {
    const meta = entry.metadata
      ? `<dl class="meta-grid"><dt>Sample</dt><dd>${esc(entry.metadata.sampleId)}</dd><dt>Buffer</dt><dd>${esc(entry.metadata.buffer)}</dd><dt>Concentration</dt><dd>${esc(entry.metadata.concentrationUm)} µM</dd><dt>Temperature</dt><dd>${esc(entry.metadata.temperatureC)} °C</dd><dt>Source</dt><dd>${esc(entry.metadata.source)}</dd></dl>`
      : "";
    return `<li class="entry"><div><strong>Plate ${esc(entry.plate)}</strong> · readout ${esc(entry.readout)} ${viaChip(entry.via)} <span class="when">${esc(when(entry.at))}</span></div>
      ${entry.notes ? `<p class="meta">${esc(entry.notes)}</p>` : ""}${meta}</li>`;
  }

  /**
   * Build the action buttons the current role and status allow.
   *
   * :param experiment: The experiment.
   * :param state: The page state.
   * :return: HTML.
   */
  static buttons(experiment, state) {
    const id = esc(experiment.id);
    const parts = [];
    if (experiment.status === "draft") {
      parts.push(`<button type="button" class="btn" data-action="open-panel" data-panel="log-entry" data-handrail="btn_log_entry">Log entry</button>`);
      parts.push(`<button type="button" class="btn" data-action="open-panel" data-panel="metadata" data-handrail="btn_add_metadata">Attach sample metadata</button>`);
      parts.push(`<button type="button" class="btn primary" data-action="request-witness" data-handrail="btn_request_witness" data-effect="write" data-experiment-id="${id}">Send to witness</button>`);
    }
    if (experiment.status === "awaiting_witness") {
      parts.push(`<button type="button" class="btn danger" data-action="sign-off" data-handrail="btn_sign_off" data-effect="irreversible" data-experiment-id="${id}" data-version="${experiment.version}">Sign as witness</button>`);
      if (state.persona !== "witness") {
        parts.push(`<span class="hint">Switch to the Witness role to sign.</span>`);
      }
    }
    return `<div class="toolbar">${parts.join("")}</div>`;
  }

  /**
   * Show who signed, when the experiment is signed.
   *
   * :param experiment: The experiment.
   * :return: HTML.
   */
  static signature(experiment) {
    if (experiment.status !== "signed") {
      return "";
    }
    return `<div class="signed-banner" role="status"><strong>Signed</strong> by the ${esc(experiment.signedBy)} · ${esc(when(experiment.signedAt))}</div>`;
  }
}
