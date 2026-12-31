import { App } from "./app.js";
import { View } from "./view.js";

/**
 * Form handling: submit each inline form through the matching LabPage method, show a refusal
 * beside the field that caused it, and keep what the person types.
 */
export class Forms {
  /**
   * Submit a form through the matching page method.
   *
   * :param event: The submit event.
   */
  static onSubmit(event) {
    const form = event.target.closest("form[data-form]");
    if (!form) {
      return;
    }
    event.preventDefault();
    const page = App.page;
    const value = (name) => form.querySelector(`[data-field="${name}"]`)?.value ?? "";
    let result = null;
    switch (form.dataset.form) {
      case "new-project":
        result = page.createProject({ name: value("name"), owner: value("owner") });
        break;
      case "new-protocol":
        result = page.createProtocol({ projectId: form.dataset.projectId, title: value("title"), steps: value("steps").split(";") });
        break;
      case "new-run":
        result = page.createRun({ protocolId: value("protocolId"), title: value("title") });
        break;
      case "add-sample":
        result = page.addSample({ name: value("name"), freezer: value("freezer"), shelf: value("shelf"), quantityUl: value("quantityUl") });
        break;
      case "comment":
        result = page.addComment({ runId: value("runId"), by: value("by"), text: value("text") });
        break;
      default:
        break;
    }
    if (result && result.ok) {
      page.clearDraft();
      page.togglePanel(null);
      View.announce("Saved.");
    } else if (result) {
      Forms.showError(form, result);
    }
  }

  /**
   * Show a refusal beside the form, and mark the field that caused it.
   *
   * :param form: The form.
   * :param result: The refusal.
   */
  static showError(form, result) {
    form.querySelector("[data-error]").textContent = result.reason;
    for (const input of form.querySelectorAll("[data-field]")) {
      input.removeAttribute("aria-invalid");
    }
    const bad = result.field ? form.querySelector(`[data-field="${result.field}"]`) : null;
    if (bad) {
      bad.setAttribute("aria-invalid", "true");
      bad.focus();
    }
  }

  /**
   * Keep what the person types, so a redraw never erases it.
   *
   * :param event: The input event.
   */
  static onInput(event) {
    const target = event.target;
    if (target.dataset && target.dataset.draft) {
      App.page.setDraft(target.dataset.draft, target.value);
    }
  }

  /**
   * Move focus to the first field of the panel that just opened, but never take focus from a
   * field the person is already typing in.
   */
  static focusFirstField() {
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active.closest && active.closest("form[data-form]") && active.matches("input, select, textarea")) {
        return;
      }
      document.querySelector("form[data-form]:not([hidden]) input, form[data-form]:not([hidden]) select")?.focus();
    });
  }
}
