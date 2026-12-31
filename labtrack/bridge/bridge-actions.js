// The actions LabTrack shares with OTHER agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in a hidden frame on this origin, which has no
// page. When another site's assistant asks LabTrack "how do I do this?", the question runs
// here, on that visitor's browser and key, and only the actions registered below are reachable.
//
// SAFETY: this shares ONE read, and no write at all. The read only ranks the published
// procedures and returns a Procedure Link. It reads nothing from any visitor's page, and it
// never returns a record, a name or a private note. callerOrigins is an exact list, never "*",
// because the link points a visitor at this site.
import { ProcedureLinks } from "../handrail/links.js";
import { ProcedureSearch } from "../handrail/search.js";
import { ProcedureSchema } from "../handrail/schema.js";

/**
 * Shares the one read other sites may use.
 */
class BridgeActions {
  static CALLERS_FILE = new URL("./bridge-callers.json", import.meta.url).href;
  static CALLERS = [];
  static PROCEDURES = new URL("../procedures.json", import.meta.url).href;
  static PAGE = new URL("../index.html", import.meta.url).href;
  static SITE = "LabTrack";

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
   * Read the allowed callers. Fails closed: a missing, malformed or wildcard list shares nothing.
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
   * Describe the shared read: how is a task done in LabTrack, and where is the link.
   *
   * :return: The action definition.
   */
  static howToAction() {
    return {
      name: "find_procedure",
      description: "Ask LabTrack how a task is done in its lab management app. Pass the task in plain words, and optionally which project or run (such as P-1 or R-102). Returns the best matching published procedure, its steps in words, and a Procedure Link that opens the guided walkthrough on LabTrack. Reads only LabTrack's published how-to data. It changes nothing and returns no records.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: {
          request: { type: "string", minLength: 2, maxLength: 200, description: "The task, in plain words." },
          experimentId: { type: "string", minLength: 3, maxLength: 12, description: "Optional key, such as a project id P-1 or a run id R-102." },
        },
      },
      execute: BridgeActions.howTo,
    };
  }

  /**
   * Rank the published procedures for a request and build the link.
   *
   * :param args: The validated arguments.
   * :return: The match with its link, or {found: false, canDo} when LabTrack has no control for it.
   */
  static async howTo(args) {
    const response = await fetch(BridgeActions.PROCEDURES);
    if (!response.ok) {
      return { found: false, site: BridgeActions.SITE, reason: `LabTrack's how-to data answered ${response.status}.` };
    }
    const doc = await response.json();
    if (!ProcedureSchema.validate(doc).ok) {
      return { found: false, site: BridgeActions.SITE, reason: "LabTrack's how-to data is not valid, so it will not guess." };
    }
    const canDo = Object.values(doc.procedures).map((procedure) => procedure.title);
    if (ProcedureSearch.unsupportedTerm(doc, args.request)) {
      return { found: false, site: BridgeActions.SITE, reason: "LabTrack has no control for that. It will not invent one.", canDo };
    }
    const best = ProcedureSearch.rank(doc, args.request, 1)[0];
    if (!best) {
      return { found: false, site: BridgeActions.SITE, reason: "LabTrack has no published procedure for that.", canDo };
    }
    const procedure = doc.procedures[best.id];
    const key = args.experimentId || (/\b(P-\d+|R-\d+)\b/i.exec(args.request)?.[1]?.toUpperCase()) || null;
    const link = ProcedureLinks.build(BridgeActions.PAGE, best.id, procedure.needsKey ? key : null);
    return {
      found: true,
      site: BridgeActions.SITE,
      procedureId: best.id,
      title: procedure.title,
      summary: procedure.summary,
      steps: procedure.steps.map((step) => step.say),
      link,
      note: "Give the visitor this link. Opening it starts the walkthrough on LabTrack, where the page checks every step.",
    };
  }
}

export const registerActions = BridgeActions.registerActions;
