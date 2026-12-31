/**
 * The one list of connected sites for this page load. hub-links.js (which guards the chat's
 * links) and the sites panel both read it, so a site the visitor adds is trusted for links
 * only after it connected and not before.
 */
export class HubRegistry {
  /** The HubConnections, set by the sites panel when it starts. */
  static connections = null;

  /**
   * The origins whose Procedure Links the chat may show as buttons, with the name to put on
   * each. A site counts only when it is connected, and only if it can really guide.
   *
   * :param partners: [{origin, name}] the Hub is built for. They are always trusted for links.
   * :return: {origin: name}.
   */
  static trusted(partners) {
    const out = Object.fromEntries(partners.map((one) => [one.origin, one.name]));
    for (const site of HubRegistry.connections?.sites || []) {
      if (site.status === "connected" && site.canGuide) {
        out[site.origin] = site.name;
      }
    }
    return out;
  }
}
