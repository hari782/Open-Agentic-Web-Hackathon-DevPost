import { HubConnections } from "./hub-connections.js";
import { HubRegistry } from "./hub-registry.js";
import { HubAsk } from "./hub-ask.js";
import { HubBridge } from "./hub-bridge.js";
import { HubPanel } from "./hub-panel.js";
import { HubAskFlow } from "./hub-ask-flow.js";

/**
 * Starts the Hub's connected-sites panel and ask box on the page. The sites the Hub is built for
 * (partners.json) are listed and checked at once; sites the visitor added earlier are listed and
 * re-checked too, never trusted from storage.
 */
export class HubBoot {
  /**
   * Boot the panel.
   *
   * :param doc: The Document.
   * :return: {panel, flow, connections}, or null when the page has no panel.
   */
  static async start(doc) {
    const root = doc.querySelector("#sites");
    if (!root) {
      return null;
    }
    const data = await (await fetch(new URL("../partners.json", import.meta.url))).json();
    const known = (Array.isArray(data.partners) ? data.partners : []).map((one) => ({ origin: String(one.origin), name: String(one.name) }));
    const connections = new HubConnections({ self: doc.defaultView.location.origin, known, storage: doc.defaultView.localStorage });
    HubRegistry.connections = connections;
    const panel = new HubPanel({ doc, root, connections });
    const flow = new HubAskFlow({ doc, root, ask: new HubAsk({ connections, bridge: HubBridge.ask }) });
    panel.start();
    flow.start();
    for (const site of connections.sites) {
      connections.connect(site.origin);
    }
    doc.documentElement.dataset.hubpanel = "ready";
    return { panel, flow, connections };
  }
}

if (typeof window !== "undefined") {
  HubBoot.start(document).catch((error) => console.error("The sites panel could not start", error));
}
