/**
 * "Show me": make the control of a step reachable, using only the page's own view and panel
 * switches. It never clicks, types or saves anything.
 *
 * Where a control lives is published data (the target's "reveal" in procedures.json), not
 * code, so a model can never choose a screen: it only names a procedure and a step.
 */
export class Reveal {
  /**
   * Bring up the screen and panel a control lives on.
   *
   * :param page: The BenchPage.
   * :param where: The target's published {view, panel}, or undefined when it is always shown.
   * :param key: The experiment the person chose, if any.
   * :return: {ok: true} or {ok: false, reason}.
   */
  static apply(page, where, key) {
    if (!where) {
      return { ok: true };
    }
    if (where.view === "experiment") {
      const id = key || page.ui.experimentId;
      if (!id || !page.getState().experiments.some((experiment) => experiment.id === id)) {
        return { ok: false, reason: "No experiment is open yet. Open one from Experiments first." };
      }
      if (page.ui.view !== "experiment" || page.ui.experimentId !== id) {
        page.openView("experiment", id);
      }
    } else if (page.ui.view !== where.view) {
      const opened = page.openView(where.view);
      if (!opened.ok) {
        return { ok: false, reason: opened.reason };
      }
    }
    if (where.panel && page.ui.panel !== where.panel) {
      const toggled = page.togglePanel(where.panel);
      if (!toggled.ok) {
        return { ok: false, reason: toggled.reason };
      }
    }
    return { ok: true };
  }
}
