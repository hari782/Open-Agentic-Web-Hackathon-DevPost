import { esc, field, select, stateChip } from "./html.js";

/**
 * One LabTrack project: its protocols and runs, with the inline forms that add to it.
 */
export class ProjectView {
  /**
   * The open project's screen.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :return: HTML.
   */
  static html(state, draft) {
    const project = state.projects.find((one) => one.id === state.openProjectId);
    if (!project) {
      return "<p>Open a project from Projects first.</p>";
    }
    const protocols = state.protocols.filter((one) => one.projectId === project.id);
    const runs = state.runs.filter((one) => one.projectId === project.id);
    const list = protocols.map((protocol) => `<li><strong>${esc(protocol.title)}</strong> <span class="meta">${protocol.steps.length} steps</span></li>`).join("") || "<li>No protocols yet.</li>";
    const runRows = runs.map((run) => `<li>${stateChip(run.state)} <strong>${esc(run.id)}</strong> ${esc(run.title)} ${run.result ? `<span class="meta">· ${esc(run.result)}</span>` : ""}</li>`).join("") || "<li>No runs yet.</li>";
    return `<h3>${esc(project.name)} <span class="meta">${esc(project.owner)}</span></h3>
      <div class="toolbar">
        <button type="button" class="btn" data-action="open-panel" data-panel="new-protocol" data-handrail="btn_new_protocol">New protocol</button>
        <button type="button" class="btn primary" data-action="open-panel" data-panel="new-run" data-handrail="btn_new_run">Plan a run</button>
        <button type="button" class="btn ghost" data-action="archive-project" data-project-id="${esc(project.id)}" data-archived="${project.archived ? "false" : "true"}" data-handrail="btn_archive_project" data-effect="write">${project.archived ? "Restore project" : "Archive project"}</button>
      </div>
      ${ProjectView.protocolForm(state, draft, project)}
      ${ProjectView.runForm(state, draft, protocols)}
      <h4>Protocols</h4><ul class="plain">${list}</ul>
      <h4>Runs</h4><ul class="plain">${runRows}</ul>`;
  }

  /**
   * The inline "new protocol" form.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :param project: The open project.
   * :return: HTML.
   */
  static protocolForm(state, draft, project) {
    return `<form class="panel form" data-form="new-protocol" data-project-id="${esc(project.id)}" ${state.openPanel === "new-protocol" ? "" : "hidden"} aria-label="New protocol">
        <h3>New protocol</h3>
        ${field({ id: "pr-title", label: "Protocol title", key: "prTitle", handrail: "fld_protocol_title", value: draft.prTitle || "", field: "title" })}
        ${field({ id: "pr-steps", label: "Steps (use ; between steps)", key: "prSteps", handrail: "fld_protocol_steps", value: draft.prSteps || "", field: "steps" })}
        <div class="row"><button type="submit" class="btn primary" data-handrail="btn_create_protocol" data-effect="write">Save protocol</button>
        <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
        <p class="form-error" role="alert" data-error></p>
      </form>`;
  }

  /**
   * The inline "plan a run" form.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :param protocols: The open project's protocols.
   * :return: HTML.
   */
  static runForm(state, draft, protocols) {
    const options = protocols.map((protocol) => [protocol.id, protocol.title]);
    return `<form class="panel form" data-form="new-run" ${state.openPanel === "new-run" ? "" : "hidden"} aria-label="Plan a run">
        <h3>Plan a run</h3>
        ${select({ id: "rn-protocol", label: "Protocol", key: "rnProtocol", handrail: "fld_run_protocol", value: draft.rnProtocol || options[0]?.[0], field: "protocolId", options })}
        ${field({ id: "rn-title", label: "Run title", key: "rnTitle", handrail: "fld_run_title", value: draft.rnTitle || "", field: "title" })}
        <div class="row"><button type="submit" class="btn primary" data-handrail="btn_create_run" data-effect="write">Plan run</button>
        <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
        <p class="form-error" role="alert" data-error></p>
      </form>`;
  }
}
