import { esc, field, stateChip } from "./html.js";

/**
 * LabTrack's overview and project list. Every control carries a data-handrail mark so the
 * guide can point at it, and every action runs through a LabPage method. The view never holds
 * its own data.
 */
export class ProjectViews {
  /**
   * The overview: the numbers and what is running.
   *
   * :param state: The page state.
   * :return: HTML.
   */
  static overview(state) {
    const open = state.runs.filter((run) => run.state !== "done");
    const tiles = [
      ["Projects", state.projects.filter((one) => !one.archived).length],
      ["Protocols", state.protocols.length],
      ["Runs in progress", open.length],
      ["Samples in storage", state.samples.length],
    ].map(([label, value]) => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span></div>`).join("");
    const rows = open.map((run) => `<li>${stateChip(run.state)} <strong>${esc(run.id)}</strong> ${esc(run.title)}</li>`).join("") || "<li>Nothing is running.</li>";
    return `<div class="tiles">${tiles}</div><h3>Runs to look after</h3><ul class="plain">${rows}</ul>`;
  }

  /**
   * The projects list, with the inline "new project" form.
   *
   * :param state: The page state.
   * :param draft: The typed drafts.
   * :return: HTML.
   */
  static projects(state, draft) {
    const cards = state.projects.map((project) => {
      const runs = state.runs.filter((run) => run.projectId === project.id).length;
      return `<article class="card" data-project="${esc(project.id)}">
        <h3>${esc(project.name)} ${project.archived ? '<span class="chip chip-archived">archived</span>' : ""}</h3>
        <p class="meta">${esc(project.owner)} · ${runs} run${runs === 1 ? "" : "s"}</p>
        <button type="button" class="btn small" data-action="open-project" data-handrail="btn_open_project" data-handrail-key="${esc(project.id)}">Open project</button>
      </article>`;
    }).join("");
    const open = state.openPanel === "new-project";
    return `<div class="toolbar"><button type="button" class="btn primary" data-action="open-panel" data-panel="new-project" data-handrail="btn_new_project">New project</button></div>
      <form class="panel form" data-form="new-project" ${open ? "" : "hidden"} aria-label="New project">
        <h3>New project</h3>
        ${field({ id: "pj-name", label: "Project name", key: "pjName", handrail: "fld_project_name", value: draft.pjName || "", field: "name" })}
        ${field({ id: "pj-owner", label: "Owner", key: "pjOwner", handrail: "fld_project_owner", value: draft.pjOwner || "", field: "owner" })}
        <div class="row"><button type="submit" class="btn primary" data-handrail="btn_create_project" data-effect="write">Create project</button>
        <button type="button" class="btn ghost" data-action="close-panel">Cancel</button></div>
        <p class="form-error" role="alert" data-error></p>
      </form>
      <div class="cards">${cards}</div>`;
  }
}
