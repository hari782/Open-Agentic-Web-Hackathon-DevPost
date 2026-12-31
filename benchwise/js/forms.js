import { App } from "./app.js";
import { View } from "./view.js";

/**
 * Form handling: submit each inline form through the matching BenchPage method, show a
 * refusal beside the field that caused it, and keep what the person types.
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
    const experimentId = form.dataset.experimentId;
    let result = null;
    switch (form.dataset.form) {
      case "new-notebook":
        result = page.createNotebook({ title: value("title"), project: value("project") });
        break;
      case "new-experiment":
        result = page.createExperiment({ notebookId: value("notebookId"), title: value("title") });
        break;
      case "log-entry":
        result = page.saveEntry({ experimentId, plate: Number(value("plate")), readout: value("readout") === "" ? NaN : Number(value("readout")), notes: value("notes") });
        break;
      case "metadata":
        result = page.attachMetadata({ experimentId, entryId: value("entryId"), sampleId: value("sampleId") });
        break;
      default:
        break;
    }
    if (result && result.ok) {
      page.clearDraft();
      page.togglePanel(null);
      Forms.afterCreate(form.dataset.form, result, page);
      View.announce("Saved.");
    } else if (result) {
      Forms.showError(form, result);
    }
  }

  /**
   * After a create, open what was created so the person lands where they expect.
   *
   * :param kind: The form name.
   * :param result: The page method's result.
   * :param page: The BenchPage.
   */
  static afterCreate(kind, result, page) {
    if (kind === "new-experiment") {
      page.openView("experiment", result.experiment.id);
    } else if (kind === "new-notebook") {
      page.openView("notebooks");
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
      if (target.hasAttribute("data-rerender")) {
        const id = target.id;
        App.page.changed();
        document.getElementById(id)?.focus();
      }
    }
  }

  /**
   * Move focus to the first field of the panel that just opened, but never take focus
   * from a field the person is already typing in.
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
