import { esc, field, stateChip } from "./html.js";

/**
 * LabTrack's other screens: all runs, the freezer inventory and the activity log.
 */
export class LabViews {
  /**
   * Every run, with the button that moves it to its next state and the comment form.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :return: HTML.
   */
  static runs(state, draft) {
    const rows = state.runs.map((run) => {
      const next = { planned: "running", running: "done" }[run.state];
      const comments = state.comments.filter((comment) => comment.runId === run.id).length;
      const move = next
        ? `<button type="button" class="btn small" data-action="advance-run" data-run="${esc(run.id)}" data-state="${esc(next)}" data-handrail="btn_advance_run" data-handrail-key="${esc(run.id)}" data-effect="write">Mark ${esc(next)}</button>`
        : "";
      return `<li class="run" data-run-row="${esc(run.id)}">${stateChip(run.state)} <strong>${esc(run.id)}</strong> ${esc(run.title)}
        ${run.result ? `<span class="meta">· ${esc(run.result)}</span>` : ""} <span class="meta">· ${comments} comment${comments === 1 ? "" : "s"}</span> ${move}</li>`;
    }).join("");
    const open = state.openPanel === "comment";
    const options = state.runs.map((run) => [run.id, `${run.id} · ${run.title}`]);
    return `<ul class="plain runs">${rows}</ul>
      <div class="toolbar"><button type="button" class="btn" data-action="open-panel" data-panel="comment" data-handrail="btn_new_comment">Add a comment</button></div>
      <form class="panel form" data-form="comment" ${open ? "" : "hidden"} aria-label="Add a comment">
        <h3>Add a comment</h3>
        <label class="field" for="cm-run"><span class="label">Run</span><select id="cm-run" data-draft="cmRun" data-handrail="fld_comment_run" data-field="runId">${options.map(([value, text]) => `<option value="${esc(value)}"${(draft.cmRun || options[0]?.[0]) === value ? " selected" : ""}>${esc(text)}</option>`).join("")}</select></label>
        ${field({ id: "cm-by", label: "Your name", key: "cmBy", handrail: "fld_comment_by", value: draft.cmBy || "", field: "by" })}
        ${field({ id: "cm-text", label: "Comment", key: "cmText", handrail: "fld_comment_text", value: draft.cmText || "", field: "text" })}
        <div class="row"><button type="submit" class="btn primary" data-handrail="btn_save_comment" data-effect="write">Post comment</button>
        <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
        <p class="form-error" role="alert" data-error></p>
      </form>`;
  }

  /**
   * The freezer inventory, with the inline "add a sample" form.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :return: HTML.
   */
  static inventory(state, draft) {
    const rows = state.samples.map((sample) => `<tr><td>${esc(sample.id)}</td><td>${esc(sample.name)}</td><td>${esc(sample.freezer)}</td><td>${esc(sample.shelf)}</td><td>${esc(sample.quantityUl)} µL</td></tr>`).join("");
    const open = state.openPanel === "add-sample";
    return `<div class="toolbar"><button type="button" class="btn primary" data-action="open-panel" data-panel="add-sample" data-handrail="btn_add_sample">Add a sample</button></div>
      <form class="panel form" data-form="add-sample" ${open ? "" : "hidden"} aria-label="Add a sample">
        <h3>Add a sample</h3>
        ${field({ id: "sm-name", label: "Sample name", key: "smName", handrail: "fld_sample_name", value: draft.smName || "", field: "name" })}
        ${field({ id: "sm-freezer", label: "Freezer", key: "smFreezer", handrail: "fld_sample_freezer", value: draft.smFreezer || "", field: "freezer" })}
        ${field({ id: "sm-shelf", label: "Shelf", key: "smShelf", handrail: "fld_sample_shelf", value: draft.smShelf || "", field: "shelf" })}
        ${field({ id: "sm-qty", label: "Quantity (µL)", key: "smQty", handrail: "fld_sample_quantity", value: draft.smQty || "", field: "quantityUl", type: "number" })}
        <div class="row"><button type="submit" class="btn primary" data-handrail="btn_save_sample" data-effect="write">Save sample</button>
        <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
        <p class="form-error" role="alert" data-error></p>
      </form>
      <table class="grid"><thead><tr><th>ID</th><th>Sample</th><th>Freezer</th><th>Shelf</th><th>Quantity</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  /**
   * The activity log: every change and whether a person or the assistant made it.
   *
   * :param lines: The audit trail.
   * :return: HTML.
   */
  static log(lines) {
    const rows = lines.slice().reverse().map((line) => `<li data-audit-list-item><span class="meta">${esc(String(line.at).slice(0, 16).replace("T", " "))}</span> ${esc(line.detail)} ${line.via === "agent" ? '<span class="chip chip-agent">via assistant</span>' : ""}</li>`).join("") || "<li>No changes yet.</li>";
    return `<ul class="plain" data-handrail="list_activity">${rows}</ul>`;
  }
}
