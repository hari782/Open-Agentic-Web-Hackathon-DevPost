import { ActionBridgeClient } from "../runtime/action-transport.js";

/**
 * Asks one site's action bridge how a task is done. The question goes only to that site, in a
 * hidden frame, through the same bridge the chat uses, and no AI model is involved. The caller
 * must already have the visitor's agreement; this module never decides that.
 */
export class HubBridge {
  /**
   * Ask a site's find_procedure read.
   *
   * :param origin: The site's origin.
   * :param request: The question, in plain words.
   * :return: What the site's find_procedure returned.
   * :raises Error: When the bridge is unavailable (blocked, down, or not shared with this Hub).
   */
  static async ask(origin, request) {
    const client = new ActionBridgeClient(`${origin}/bridge/action-bridge.html`, "Partner site");
    try {
      await client.connect();
      return await client.request("execute", { name: "find_procedure", args: { request }, requestId: `ask-${Date.now()}`, slyData: {} });
    } finally {
      client.dispose();
    }
  }
}
