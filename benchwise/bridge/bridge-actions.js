// The actions Benchwise shares with OTHER agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in a hidden frame on this origin, which has
// no page. When another site's assistant asks Benchwise "how do I do this?", the question
// runs here, on that visitor's browser and key, and only the actions registered below are
// reachable.
//
// SAFETY: this shares ONE read, and no write at all. The read only ranks the published
// procedures and returns a Procedure Link. It reads nothing from any visitor's page, and it
// never returns a record, a name or a private note. callerOrigins is an exact list, never
// "*", because the link points a visitor at this site.
import { ProcedureLinks } from "../handrail/links.js";
import { ProcedureSearch } from "../handrail/search.js";
import { ProcedureSchema } from "../handrail/schema.js";

/**
 * Shares the one read other sites may use.
 */
class BridgeActions {
  /**
   * Where the allowed callers are listed (rendered per environment by tools/build.mjs).
   */
  static CALLERS_FILE = new URL("./bridge-callers.json", import.meta.url).href;

  /**
   * The only sites allowed to call these actions. Read from bridge-callers.json at load, as
   * exact origins with the port. Never "*".
   */
  static CALLERS = [];

  /**
   * Where the published procedures live, next to this folder.
   */
  static PROCEDURES = new URL("../procedures.json", import.meta.url).href;

  /**
   * This site's own page, which a Procedure Link points at.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared read with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static async registerActions(actions) {
    BridgeActions.CALLERS = await BridgeActions.loadCallers();
    if (BridgeActions.CALLERS.length === 0) {
      return;
    }
    actions.register(BridgeActions.howToAction());
  }

  /**
   * Read the allowed callers. Fails closed: if the list is missing, malformed or contains a
   * wildcard or anything that is not an exact origin, nobody is allowed and nothing is shared.
   *
   * :return: A list of exact origins, possibly empty.
   */
  static async loadCallers() {
    try {
      const response = await fetch(BridgeActions.CALLERS_FILE);
      if (!response.ok) {
        return [];
      }
      const data = await response.json();
      const list = Array.isArray(data.callers) ? data.callers : [];
      return list.filter((origin) => {
        try {
          return typeof origin === "string" && origin !== "*" && new URL(origin).origin === origin;
        } catch {
          return false;
        }
      });
    } catch {
      return [];
    }
  }

  /**
   * Describe the shared read: how is a task done in Benchwise, and where is the link.
   *
   * :return: The action definition.
   */
  static howToAction() {
    return {
      name: "find_procedure",
      description: "Ask Benchwise how a task is done in its lab notebook. Pass the task in plain words, and optionally which experiment (such as EXP-0412). Returns the best matching published procedure, its steps in words, and a Procedure Link that opens the guided walkthrough on Benchwise. Reads only Benchwise's published how-to data. It changes nothing and returns no records.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: {
          request: { type: "string", minLength: 2, maxLength: 200, description: "The task, in plain words." },
          experimentId: { type: "string", minLength: 8, maxLength: 12, description: "Optional experiment id, such as EXP-0412." },
        },
      },
      execute: BridgeActions.howTo,
    };
  }

  /**
   * Rank the published procedures for a request and build the link.
   *
   * :param args: The validated arguments.
   * :return: The match with its link, or {found: false, canDo} when Benchwise has no control for it.
   */
  static async howTo(args) {
    const response = await fetch(BridgeActions.PROCEDURES);
    if (!response.ok) {
      return { found: false, reason: `Benchwise's how-to data answered ${response.status}.` };
    }
    const doc = await response.json();
    const check = ProcedureSchema.validate(doc);
    if (!check.ok) {
      return { found: false, reason: "Benchwise's how-to data is not valid, so it will not guess." };
    }
    const canDo = Object.values(doc.procedures).map((procedure) => procedure.title);
    if (ProcedureSearch.unsupportedTerm(doc, args.request)) {
      return { found: false, reason: "Benchwise has no control for that. It will not invent one.", canDo };
    }
    const best = ProcedureSearch.rank(doc, args.request, 1)[0];
    if (!best) {
      return { found: false, reason: "Benchwise has no published procedure for that.", canDo };
    }
    const procedure = doc.procedures[best.id];
    const key = args.experimentId || ProcedureSearch.experimentId(args.request) || null;
    const link = ProcedureLinks.build(BridgeActions.PAGE, best.id, procedure.needsKey ? key : null);
    return {
      found: true,
      procedureId: best.id,
      title: procedure.title,
      summary: procedure.summary,
      steps: procedure.steps.map((step) => step.say),
      link: link,
      note: "Give the visitor this link. Opening it starts the walkthrough on Benchwise, where the page checks every step.",
    };
  }
}

export const registerActions = BridgeActions.registerActions;
