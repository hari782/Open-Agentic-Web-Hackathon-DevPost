import { HubRegistry } from "./js/hub-registry.js";
import { LinkGuard } from "./js/link-guard.js";

/**
 * Start the link guard on the chat. It trusts the partners the Hub is built for, plus any site
 * the visitor added AND that connected successfully and can really guide. Anything else that
 * looks like a Procedure Link is replaced by the reason it was removed.
 */
export class HubLinks {
  /**
   * Read the partners and watch the chat for links.
   */
  static async start() {
    try {
      const partners = await HubLinks.partners();
      const wait = window.setInterval(() => {
        const list = document.querySelector("#ns-msgs");
        if (list) {
          window.clearInterval(wait);
          new LinkGuard(() => HubRegistry.trusted(partners), document).watch(list);
          document.documentElement.dataset.linkguard = "ready";
        }
      }, 200);
    } catch (error) {
      console.error("Link guard could not start", error);
    }
  }

  /**
   * The partners this Hub is built for, from its own partners.json.
   *
   * :return: [{origin, name}].
   */
  static async partners() {
    const data = await (await fetch(new URL("./partners.json", import.meta.url))).json();
    return (Array.isArray(data.partners) ? data.partners : []).map((one) => ({ origin: String(one.origin), name: String(one.name) }));
  }
}

if (typeof window !== "undefined") {
  HubLinks.start();
}
