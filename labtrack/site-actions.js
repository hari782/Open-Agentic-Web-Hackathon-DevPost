// Registers LabTrack's operations with the agent runtime. agent-manifest.json loads this module
// through "actions.module". Only the names in "actions.agentTools" become model tools, called
// website_<name>.
//
// Each action wraps a method of the running page (App.page), so the business rules stay in
// js/store.js and js/ops-*.js. LabTrack has no irreversible step, so the assistant can never do
// something that cannot be undone here. A write is always marked via = "agent" in the activity log.
import { App } from "./js/app.js";

/**
 * Describes LabTrack's operations as actions the agents can call.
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
    actions.register(SiteActions.createProjectAction());
  }

  /**
   * Describe the read action that returns the page's data and current state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_state",
      description: "Read LabTrack's projects, protocols, runs (with their state), the freezer samples and the comments, and which screen is open. Call it first in a turn that needs facts. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * Describe the read action that ranks published procedures for a request.
   *
   * :return: The action definition.
   */
  static findProcedureAction() {
    return {
      name: "find_procedure",
      description: "Find how to do something in LabTrack. Pass the visitor's request in plain words. Returns up to 3 published procedures (id, title, score), or refused with what LabTrack can do when it has nothing for that. Call it before guiding. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: { request: { type: "string", minLength: 2, maxLength: 400, description: "The visitor's request in plain words." } },
      },
      execute: (args) => App.page.findProcedure(args.request),
    };
  }

  /**
   * Describe the UI-only write that points at one step. It never clicks anything.
   *
   * :return: The action definition.
   */
  static showStepAction() {
    return {
      name: "show_step",
      description: "Point at one step of a published procedure on the live page: a glowing ring appears on the real control and the step is read aloud. Use a procedureId from website_find_procedure and a step starting at 1. It only points. It never clicks, types or saves.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["procedureId", "step"],
        properties: {
          procedureId: { type: "string", minLength: 2, maxLength: 40, description: "A procedure id from website_find_procedure." },
          step: { type: "integer", minimum: 1, maximum: 20, description: "The step number, starting at 1." },
          key: { type: "string", minLength: 1, maxLength: 40, description: "Optional: which project or run, such as P-1 or R-102." },
        },
      },
      execute: (args) => App.page.showStep(args),
    };
  }

  /**
   * Describe an undoable write: create a project. Called only when the visitor asks.
   *
   * :return: The action definition.
   */
  static createProjectAction() {
    return {
      name: "create_project",
      description: "Call only when the visitor asks. Create a project with a name and an owner. It can be archived again, so it is undoable. The visitor must have given both the name and the owner: ask for what is missing and never invent either.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "owner"],
        properties: {
          name: { type: "string", minLength: 3, maxLength: 80, description: "The project's name, as the visitor said it." },
          owner: { type: "string", minLength: 2, maxLength: 60, description: "Who owns it, as the visitor said it." },
        },
      },
      execute: (args) => App.page.createProject(args, "agent"),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
