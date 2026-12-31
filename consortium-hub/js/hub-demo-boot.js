import { HubDemo } from "./hub-demo.js";
import { ActionBridgeClient } from "../runtime/action-transport.js";

/**
 * Starts the keyless demo on the deliverable cards. The question goes to Benchwise through
 * its real action bridge, the same path the assistant's call takes, with no model involved.
 */
export class HubDemoBoot {
  /**
   * Ask Benchwise's bridge how a task is done.
   *
   * :param partner: The partner origin from allowed_peers.
   * :param request: The fixed question.
   * :param experimentId: The experiment the question is about.
   * :return: What Benchwise's find_procedure returned.
   */
  static async ask(partner, request, experimentId) {
    const client = new ActionBridgeClient(`${partner}/bridge/action-bridge.html`, "Benchwise");
    try {
      await client.connect();
      return await client.request("execute", { name: "find_procedure", args: { request, experimentId }, requestId: `demo-${Date.now()}`, slyData: {} });
    } finally {
      client.dispose();
    }
  }

  /**
   * Read the one allowed partner and start listening.
   */
  static async start() {
    const list = document.querySelector("#deliverable-list");
    if (!list) {
      return;
    }
    let partner = null;
    try {
      const manifest = await (await fetch(new URL("../agent-manifest.json", import.meta.url))).json();
      partner = (manifest.allowed_peers || [])[0] || null;
    } catch (error) {
      console.error("The demo could not read the manifest", error);
    }
    HubDemoBoot.demo = new HubDemo({ doc: document, partner, ask: HubDemoBoot.ask });
    HubDemoBoot.demo.watch(list);
    document.documentElement.dataset.hubdemo = "ready";
  }
}

HubDemoBoot.start();
