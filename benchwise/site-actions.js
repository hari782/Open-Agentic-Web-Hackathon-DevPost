// Registers Benchwise's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method of the running page (App.page). The business rules stay in
// js/store.js and js/ops-*.js. Operations return {ok: false, reason, field} when they
// refuse input, before changing anything. A throw is reported as "unknown".
// js/app.js is imported by the same URL index.html uses, so there is one page state.
//
// SAFETY: no action takes a persona argument. The persona is page state, set only by the
// page's own switch. Every action here passes via = "agent" so the audit trail shows who
// did it.
import { App } from "./js/app.js";

/**
 * Describes the notebook's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.findProcedureAction());
    actions.register(SiteActions.showStepAction());
    actions.register(SiteActions.proposePlanAction());
    actions.register(SiteActions.doStepAction());
    actions.register(SiteActions.logEntryAction());
    actions.register(SiteActions.signOffAction());
  }

  /**
   * Describe the UI-only write that shows the plan preview card. It approves nothing.
   *
   * :return: The action definition.
   */
  static proposePlanAction() {
    return {
      name: "propose_plan",
      description: "Use when the visitor asks you to DO something for them (not just show them). Propose the steps; the page shows the visitor a preview card with Do these steps and Discard plan. This changes nothing and approves nothing. Allowed step kinds: create_notebook, create_experiment, log_entry, attach_metadata, send_to_witness. Signing is NOT a plan step: use website_request_signoff for that. Later steps may use \"last\" for the notebook or experiment an earlier step creates. Returns a planId and the preview lines; then tell the visitor to press the button, and call website_do_step only after they do.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title", "steps"],
        properties: {
          title: { type: "string", minLength: 3, maxLength: 80, description: "A short heading for the card." },
          steps: {
            type: "array",
            minItems: 1,
            maxItems: 12,
            description: "The steps, in order.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["kind"],
              properties: {
                kind: { type: "string", enum: ["create_notebook", "create_experiment", "log_entry", "attach_metadata", "send_to_witness"], description: "What the step does." },
                title: { type: "string", maxLength: 80, description: "Title, for create_notebook and create_experiment." },
                project: { type: "string", maxLength: 40, description: "Project name, for create_notebook." },
                notebook: { type: "string", maxLength: 60, description: "Notebook title, or last, for create_experiment." },
                experimentId: { type: "string", maxLength: 12, description: "An experiment id, or last, for log_entry, attach_metadata, send_to_witness." },
                plate: { type: "integer", minimum: 1, maximum: 6, description: "Plate number, for log_entry." },
                readout: { type: "number", minimum: 0, maximum: 10000, description: "Readout, for log_entry." },
                notes: { type: "string", maxLength: 280, description: "Optional notes, for log_entry." },
                sampleId: { type: "string", maxLength: 20, description: "Sample id on the entry's plate, for attach_metadata." },
              },
            },
          },
        },
      },
      execute: SiteActions.proposePlan,
    };
  }

  /**
   * Validate a plan and show the card.
   *
   * :param args: The validated arguments.
   * :return: The plan id and preview, or a refusal naming the bad step.
   */
  static proposePlan(args) {
    return App.page.proposePlan(args);
  }

  /**
   * Describe the write that runs the next approved step. It refuses without approval.
   *
   * :return: The action definition.
   */
  static doStepAction() {
    return {
      name: "do_step",
      description: "Run the NEXT step of a plan the visitor has approved on the preview card. Call it once per step until remaining is 0. It refuses with awaiting-approval until the visitor presses Do these steps, and with cancelled if they discarded the plan; if refused, tell the visitor and stop. It never signs anything and never takes a role: the page decides who is acting. Returns what it did and how many steps remain.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["planId"],
        properties: {
          planId: { type: "string", minLength: 4, maxLength: 20, description: "The planId from website_propose_plan." },
        },
      },
      execute: SiteActions.doStep,
    };
  }

  /**
   * Run one approved step through the page's own methods.
   *
   * :param args: The validated arguments.
   * :return: What ran, or a refusal.
   */
  static doStep(args) {
    return App.page.doStep(args);
  }

  /**
   * Describe the read action that ranks published procedures for a request.
   *
   * :return: The action definition.
   */
  static findProcedureAction() {
    return {
      name: "find_procedure",
      description: "Find how to do something in Benchwise. Pass the visitor's request in plain words. Returns up to 3 published procedures (id, title, score), or refused true with what Benchwise can do when it has no control for the request. Call it before showing steps. You may only guide with a procedure id this returns. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: {
          request: { type: "string", minLength: 2, maxLength: 400, description: "The visitor's request in plain words." },
        },
      },
      execute: SiteActions.findProcedure,
    };
  }

  /**
   * Run the deterministic search through the page.
   *
   * :param args: The validated arguments.
   * :return: The candidates or a refusal.
   */
  static findProcedure(args) {
    return App.page.findProcedure(args.request);
  }

  /**
   * Describe the UI-only write that points at one step. It never clicks anything.
   *
   * :return: The action definition.
   */
  static showStepAction() {
    return {
      name: "show_step",
      description: "Point at one step of a published procedure on the live page: a glowing ring appears on the real control and the step is read aloud. Use a procedureId from website_find_procedure and a step number from 1. For a step on a specific experiment pass key, such as EXP-0412. The site checks the step against the live page and refuses one it cannot prove, with a reason you must pass on. It never clicks, types or changes data.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["procedureId", "step"],
        properties: {
          procedureId: { type: "string", minLength: 2, maxLength: 40, description: "A procedure id from website_find_procedure." },
          step: { type: "integer", minimum: 1, maximum: 20, description: "The step number, starting at 1." },
          key: { type: "string", minLength: 1, maxLength: 40, description: "Optional: which experiment, such as EXP-0412." },
        },
      },
      execute: SiteActions.showStep,
    };
  }

  /**
   * Show a step through the page's guide.
   *
   * :param args: The validated arguments.
   * :return: The step, or a refusal with its reason code.
   */
  static showStep(args) {
    return App.page.showStep(args);
  }

  /**
   * Describe an undoable write: log an assay entry on a draft experiment.
   *
   * :return: The action definition.
   */
  static logEntryAction() {
    return {
      name: "log_entry",
      description: "Call only when the visitor asks. Log one assay entry (plate, readout, optional notes) on a DRAFT experiment, using an experiment id from website_get_state. Returns the new entry and version, or ok false with a reason. It does not send anything to the witness.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["experimentId", "plate", "readout"],
        properties: {
          experimentId: { type: "string", minLength: 8, maxLength: 12, description: "An experiment id from website_get_state, such as EXP-0412." },
          plate: { type: "integer", minimum: 1, maximum: 6, description: "The plate number, 1 to 6." },
          readout: { type: "number", minimum: 0, maximum: 10000, description: "The assay readout." },
          notes: { type: "string", maxLength: 280, description: "Optional notes." },
        },
      },
      execute: SiteActions.logEntry,
    };
  }

  /**
   * Log an entry through the page's own function.
   *
   * :param args: The validated arguments.
   * :return: The store's result.
   */
  static logEntry(args) {
    return App.page.saveEntry(args, "agent");
  }

  /**
   * Describe the irreversible operation the visitor must confirm: witness sign-off.
   * It takes no persona. The page's current role decides, and the site refuses a sign-off
   * unless the page is on the Witness role.
   *
   * :return: The action definition.
   */
  static signOffAction() {
    return {
      name: "request_signoff",
      description: "Sign an experiment as the witness. This cannot be undone. First call website_get_state in the same turn and use the experiment's current version as expectedVersion. The page must already be on the Witness role (the visitor switches it; you cannot). The browser asks the visitor to confirm. The site refuses a stale expectedVersion. Returns a receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["experimentId", "expectedVersion"],
        properties: {
          experimentId: { type: "string", minLength: 8, maxLength: 12, description: "The experiment to sign, from website_get_state." },
          expectedVersion: { type: "integer", minimum: 0, description: "The experiment's latest version in this turn, from website_get_state." },
        },
      },
      execute: SiteActions.signOff,
    };
  }

  /**
   * Sign through the same function the page's own Sign button uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The receipt, or {ok: false, reason} when the site refuses.
   */
  static signOff(args) {
    return App.page.signOff(args, "agent");
  }

  /**
   * Describe the read action that returns the page's data and current state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_state",
      description: "Read the notebooks, experiments (with their status and version), plates, the current role (scientist or witness), the latest audit lines and the plan waiting on the preview card (plan: its planId, whether the visitor approved it, how many steps are done) on this page. Call it first in every turn, before answering about the notebook, because the visitor can also use the page. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.getState();
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
