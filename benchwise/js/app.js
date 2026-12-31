import { BenchPage } from "./page.js";

/**
 * Starts the Benchwise page. index.html loads this module.
 *
 * App.page is the running page. The assistant's actions and its confirmation dialog use
 * it too, so they share the page's data and state.
 */
export class App {
  /** The running page, set when this module loads in a browser. */
  static page = null;

  /**
   * Create the page object.
   *
   * :param doc: The page's document, or null outside a browser.
   * :return: The BenchPage.
   */
  static start(doc) {
    return new BenchPage(doc);
  }
}

App.page = App.start(typeof document === "undefined" ? null : document);
