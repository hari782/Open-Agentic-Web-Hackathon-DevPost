// Registers the Consortium Hub's operations with the agent runtime.
// Two reads, both changing nothing: the consortium's own data, and "which connected site
// publishes a procedure for this question". The second one is what keeps the Hub from
// hard-coding what each partner does: it answers from the files each site published.
import { HubApp } from "./js/app.js";
import { HubRegistry } from "./js/hub-registry.js";
import { HubSites } from "./js/hub-sites.js";

/**
 * Describes the Hub's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.findPartnerAction());
  }

  /**
   * Describe the read action that says which connected site can answer a how-to question.
   *
   * :return: The action definition.
   */
  static findPartnerAction() {
    return {
      name: "find_partner",
      description: "For a how-to question about a partner's software, ask which CONNECTED site publishes a procedure for it. Pass the visitor's question. It answers from the files each site published: it names the site to ask, or says the visitor must choose between sites, or says no connected site has a procedure for it (then call no partner). Call it first for every how-to question. Changes nothing and contacts no site.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: { request: { type: "string", minLength: 2, maxLength: 200, description: "The visitor's how-to question, in their words." } },
      },
      execute: SiteActions.findPartner,
    };
  }

  /**
   * Decide, from what each connected site published, which one to ask.
   *
   * :param args: {request}.
   * :return: {decision, site, sites, why, canDo, connected}.
   */
  static findPartner(args) {
    const sites = HubRegistry.connections?.sites || [];
    const ready = sites.filter((one) => one.status === "connected");
    const summary = ready.map((one) => ({ site: one.name, canGuide: one.canGuide, chatTool: one.known === true, publishes: one.procedures.slice(0, 12).map((procedure) => procedure.title) }));
    if (ready.length === 0) {
      return { decision: "no_site_connected", connected: summary };
    }
    const guiding = ready.filter((one) => one.canGuide);
    const picked = HubSites.pick(guiding, args.request, null);
    if (picked.site) {
      return { decision: "ask_this_site", site: picked.site.name, chatTool: picked.site.known === true, why: picked.why || "", connected: summary };
    }
    if (picked.ask) {
      return { decision: "visitor_must_choose", sites: picked.ask.map((one) => one.name), why: "More than one connected site publishes a procedure that fits.", connected: summary };
    }
    return { decision: "no_connected_site_publishes_this", connected: summary };
  }

  /**
   * Describe the read action that returns the consortium's deliverables.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_hub_state",
      description: "Read the consortium's deliverables (id, partner lab, assay, status needed or delivered, due date) and which are still needed. Call it ONLY when the visitor asks about deliverables, labs, due dates or what the consortium still needs. Do not call it for a how-to question about a partner's software. Changes nothing.",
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
   * Return a fresh copy of the Hub state.
   *
   * :return: The Hub state as plain JSON data.
   */
  static readState() {
    return HubApp.page.getState();
  }
}

export const registerActions = SiteActions.registerActions;
