import { esc, field, select } from "./html.js";

/**
 * The two inline forms on the experiment screen: log an entry, attach sample metadata.
 * Every control carries a data-handrail mark so the guide can point at it.
 */
export class ExperimentForms {
  /**
   * Build the log-entry form.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :param experiment: The experiment.
   * :return: HTML.
   */
  static logPanel(state, draft, experiment) {
    const plateOptions = [1, 2, 3, 4, 5, 6].map((number) => [number, `Plate ${number}`]);
    return `
    <form class="panel form" data-form="log-entry" data-experiment-id="${esc(experiment.id)}" ${state.openPanel === "log-entry" ? "" : "hidden"} aria-label="Log an assay entry">
      <h3>Log an assay entry</h3>
      ${select({ id: "le-plate", label: "Plate", key: "lePlate", handrail: "fld_entry_plate", value: draft.lePlate || 1, field: "plate", options: plateOptions })}
      ${field({ id: "le-readout", label: "Readout", key: "leReadout", handrail: "fld_entry_readout", value: draft.leReadout || "", field: "readout", type: "number", attrs: 'step="any" min="0"' })}
      ${field({ id: "le-notes", label: "Notes (optional)", key: "leNotes", handrail: "fld_entry_notes", value: draft.leNotes || "", field: "notes" })}
      <div class="row"><button type="submit" class="btn primary" data-handrail="btn_save_entry" data-effect="write">Save entry</button>
      <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
      <p class="form-error" role="alert" data-error></p>
    </form>`;
  }

  /**
   * Build the metadata form: pick an entry, then a sample from that entry's plate.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :param experiment: The experiment.
   * :param plates: The full plate records.
   * :return: HTML.
   */
  static metadataPanel(state, draft, experiment, plates) {
    const entryOptions = experiment.entries.map((entry) => [entry.id, `${entry.id} · plate ${entry.plate}`]);
    const chosen = experiment.entries.find((entry) => entry.id === (draft.mdEntry || entryOptions[0]?.[0]));
    const plate = chosen ? plates.find((candidate) => candidate.id === chosen.plate) : null;
    const samples = plate ? plate.wellGroups.flatMap((group) => group.samples.map((sample) => [sample.id, `${group.label} · ${sample.id} (${sample.compound})`])) : [];
    const entryField = entryOptions.length
      ? select({ id: "md-entry", label: "Entry", key: "mdEntry", handrail: "fld_metadata_entry", value: chosen?.id, field: "entryId", options: entryOptions, rerender: true })
      : '<p class="empty">Log an entry first.</p>';
    const sampleField = samples.length
      ? select({ id: "md-sample", label: "Sample on that plate", key: "mdSample", handrail: "fld_metadata_sample", value: draft.mdSample || samples[0][0], field: "sampleId", options: samples })
      : "";
    return `
    <form class="panel form" data-form="metadata" data-experiment-id="${esc(experiment.id)}" ${state.openPanel === "metadata" ? "" : "hidden"} aria-label="Attach sample metadata">
      <h3>Attach sample metadata</h3>
      ${entryField}
      ${sampleField}
      <div class="row"><button type="submit" class="btn primary" data-handrail="btn_attach_metadata" data-effect="write" ${entryOptions.length ? "" : "disabled"}>Attach metadata</button>
      <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
      <p class="form-error" role="alert" data-error></p>
    </form>`;
  }
}
