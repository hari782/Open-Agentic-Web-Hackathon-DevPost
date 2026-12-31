/**
 * Runs a learned shortcut. A shortcut is a list of published intent ids. Each is turned into
 * a step the SAME way a person's click would be handled: by calling the page's own methods.
 * Nothing is clicked, and the steps are built here in code from the published map, so they
 * never go to a model provider.
 *
 * Safety: an intent with effect "irreversible" is never run (the shortcut stops there and
 * the person finishes it by hand with the page's own confirmation). An intent that cannot
 * be turned into a step stops the shortcut instead of being skipped.
 */
export class ShortcutRunner {
  /**
   * What each published intent does through the page. Only reads and navigation, plus the
   * ordinary undoable ones. Anything not listed here cannot be run as part of a shortcut.
   */
  static HANDLERS = {
    "nav.notebooks": (page) => page.openView("notebooks"),
    "nav.experiments": (page) => page.openView("experiments"),
    "nav.plates": (page) => page.openView("plates"),
    // Opens the New notebook form and nothing more: the title and project are typed by the
    // person, and the Save is theirs. A shortcut never invents a value or saves for anyone.
    "notebook.new": (page) => {
      page.openView("notebooks");
      return page.togglePanel("new-notebook");
    },
    "experiment.new": (page) => {
      page.openView("notebooks");
      return page.togglePanel("new-experiment");
    },
    // Opens the experiment the person opened last, or the first draft when there is none.
    // It only opens a screen: it is the same as the person pressing that experiment's Open.
    "experiment.open": (page) => {
      const id = page.ui.experimentId || page.getState().experiments.find((experiment) => experiment.status === "draft")?.id;
      return id ? page.openView("experiment", id) : { ok: false, reason: "There is no experiment to open." };
    },
    "entry.log": (page) => (page.ui.experimentId ? page.openView("experiment", page.ui.experimentId) && page.togglePanel("log-entry") : { ok: false, reason: "Open an experiment first." }),
    "entry.metadata": (page) => (page.ui.experimentId ? page.openView("experiment", page.ui.experimentId) && page.togglePanel("metadata") : { ok: false, reason: "Open an experiment first." }),
  };

  /**
   * Run a shortcut's steps in order.
   *
   * :param page: The BenchPage.
   * :param steps: Intent ids.
   * :param intents: The published intents map.
   * :return: {ok, ran, stoppedAt, reason}.
   */
  static run(page, steps, intents) {
    let ran = 0;
    for (const name of steps) {
      const intent = Object.hasOwn(intents, name) ? intents[name] : null;
      if (!intent) {
        return { ok: false, ran, stoppedAt: name, reason: "That step is not published." };
      }
      if (intent.effect === "irreversible") {
        return { ok: false, ran, stoppedAt: name, reason: "This step cannot be undone, so you finish it yourself." };
      }
      const handler = Object.hasOwn(ShortcutRunner.HANDLERS, name) ? ShortcutRunner.HANDLERS[name] : null;
      if (!handler) {
        return { ok: false, ran, stoppedAt: name, reason: "This step cannot run from a shortcut. You do it by hand." };
      }
      const result = handler(page);
      if (result && result.ok === false) {
        return { ok: false, ran, stoppedAt: name, reason: result.reason };
      }
      ran += 1;
    }
    return { ok: true, ran };
  }
}
