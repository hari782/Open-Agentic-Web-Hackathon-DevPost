import { App } from "./app.js";
import { View } from "./view.js";
import { Forms } from "./forms.js";

/**
 * Wires LabTrack's buttons to the page object. Every button calls the same LabPage method an
 * assistant's action calls, so a person and an assistant follow one set of rules.
 */
export class Controls {
  /**
   * Handle a click on any button.
   *
   * :param event: The click event.
   */
  static onClick(event) {
    const button = event.target.closest("button");
    if (!button) {
      return;
    }
    Controls.dispatch(button.dataset.action, button, App.page);
  }

  /**
   * Run the operation a data-action button names.
   *
   * :param action: The data-action value.
   * :param button: The button.
   * :param page: The LabPage.
   */
  static dispatch(action, button, page) {
    const data = button.dataset;
    switch (action) {
      case "nav": page.openView(data.view); break;
      case "open-project": page.openView("project", data.handrailKey); break;
      case "open-panel": page.togglePanel(data.panel); Forms.focusFirstField(); break;
      case "close-panel": page.togglePanel(null); break;
      case "advance-run": Controls.advance(data, page); break;
      case "archive-project": Controls.report(page.setArchived({ projectId: data.projectId, archived: data.archived === "true" }), data.archived === "true" ? "Project archived." : "Project restored."); break;
      case "reset-demo": page.resetDemo(); View.announce("Demo data restored."); break;
      default: break;
    }
  }

  /**
   * Move a run to its next state. Finishing a run asks for the result first.
   *
   * :param data: The button's dataset.
   * :param page: The LabPage.
   */
  static advance(data, page) {
    let result = "";
    if (data.state === "done") {
      result = window.prompt(`Result for ${data.run}?`) || "";
    }
    Controls.report(page.setRunState({ runId: data.run, state: data.state, result }), `${data.run} is now ${data.state}.`);
  }

  /**
   * Say the result of a control.
   *
   * :param result: The page method's result.
   * :param okText: What to say on success.
   */
  static report(result, okText = "Done.") {
    View.announce(result.ok ? okText : result.reason);
    if (!result.ok) {
      window.alert(result.reason);
    }
  }

  /**
   * Start drawing and listening.
   */
  static start() {
    App.page.onChange(View.render);
    document.addEventListener("click", Controls.onClick);
    document.addEventListener("submit", Forms.onSubmit);
    document.addEventListener("input", Forms.onInput);
    View.render();
  }
}

Controls.start();
