import { LabPage } from "./page.js";
// page-guide.js installs the guide's read methods and the store operations on LabPage. It is
// loaded here, after page.js, so the two never import each other in a circle.
import "./page-guide.js";

/**
 * Starts the LabTrack page. index.html loads this module. App.page is the running page; the
 * assistant's actions and the guide use it too, so they share its data and state.
 */
export class App {
  /** The running page, set when this module loads in a browser. */
  static page = null;

  /**
   * Create the page object.
   *
   * :param doc: The page's document, or null outside a browser.
   * :return: The LabPage.
   */
  static start(doc) {
    return new LabPage(doc);
  }
}

App.page = App.start(typeof document === "undefined" ? null : document);
