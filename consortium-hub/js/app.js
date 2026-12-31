import { HubData } from "./hub-data.js";

/**
 * The running Hub page object. The Hub's page buttons and the assistant's actions both
 * use it, so there is one state. Phase 7 adds the call to Benchwise.
 */
export class HubPage {
  /**
   * :param doc: The page's document, or null in a Node test.
   */
  constructor(doc) {
    this.doc = doc;
    this.deliverables = HubData.deliverables();
  }

  /**
   * The state the page shows and the model reads. Copies only.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      demoNotice: HubData.DEMO_LABEL,
      deliverables: this.deliverables.map((item) => ({ ...item })),
      stillNeeded: this.deliverables.filter((item) => item.status === "needed").map((item) => item.id),
    };
  }
}

/**
 * Starts the Hub page. index.html loads this module.
 */
export class HubApp {
  static page = null;
}

HubApp.page = new HubPage(typeof document === "undefined" ? null : document);
