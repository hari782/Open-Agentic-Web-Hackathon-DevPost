import { App } from "./app.js";
import { View } from "./view.js";
import { Forms } from "./forms.js";
import { SignDialog } from "./sign-dialog.js";

/**
 * Wires the page's buttons to the page object. Every button calls the same BenchPage
 * method the assistant's actions call, so a person and the assistant follow one set of
 * rules.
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
    const page = App.page;
    if (button.id === "persona-scientist" || button.id === "persona-witness") {
      page.setPersona(button.id.replace("persona-", ""));
      View.announce(`You are now the ${page.getState().persona}.`);
      return;
    }
    Controls.dispatch(button.dataset.action, button, page);
  }

  /**
   * Run the operation a data-action button names.
   *
   * :param action: The data-action value.
   * :param button: The button.
   * :param page: The BenchPage.
   */
  static dispatch(action, button, page) {
    const data = button.dataset;
    switch (action) {
      case "nav": page.openView(data.view); break;
      case "open-experiment": page.openView("experiment", data.handrailKey); break;
      case "pick-notebook": page.setDraft("exNotebook", data.handrailKey); page.openView("notebooks"); page.togglePanel("new-experiment"); Forms.focusFirstField(); break;
      case "open-panel": page.togglePanel(data.panel); Forms.focusFirstField(); break;
      case "close-panel": page.togglePanel(null); break;
      case "request-witness": Controls.report(page.requestWitness({ experimentId: data.experimentId }), "Sent to the witness."); break;
      case "sign-off": Controls.signOff(data, page); break;
      case "reset-demo": page.resetDemo(); View.announce("Demo data restored."); break;
      default: break;
    }
  }

  /**
   * Sign after a confirmation dialog, using the same read-only check the assistant's
   * dialog runs first, so a button that cannot work never offers a question.
   *
   * :param data: The button's dataset.
   * :param page: The BenchPage.
   */
  static async signOff(data, page) {
    const args = { experimentId: data.experimentId, expectedVersion: Number(data.version) };
    const check = page.checkSignOff(args);
    if (!check.ok) {
      Controls.report(check);
      return;
    }
    const confirmed = await SignDialog.ask(document, check.experiment);
    if (confirmed) {
      Controls.report(page.signOff(args), "Signed. Recorded in the audit trail.");
    } else {
      View.announce("Not signed.");
    }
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
