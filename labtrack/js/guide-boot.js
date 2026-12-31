import { App } from "./app.js";
import { Guide } from "../handrail/guide.js";
import { LinkOpener } from "../handrail/link-opener.js";

/**
 * Builds LabTrack's guide once the page exists and attaches it to the page object, so the
 * assistant's actions and a Procedure Link share it. This is the same HANDRAIL library
 * Benchwise uses, on a different app: the proof that it is a library, not a Benchwise feature.
 */
export class GuideBoot {
  /**
   * Open a Procedure Link in the address bar now, and again whenever it changes.
   *
   * :param guide: The Guide.
   * :param doc: The validated procedures document.
   */
  static startLinks(guide, doc) {
    const opener = new LinkOpener({ page: App.page, win: window, guide, doc, banner: document.querySelector("#link-banner") });
    GuideBoot.opener = opener;
    window.addEventListener("hashchange", () => opener.open());
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => opener.open());
    } else {
      window.setTimeout(() => opener.open(), 0);
    }
  }

  /**
   * Load procedures.json, build the guide and attach it. A bad file is reported, never used,
   * and the rest of the page keeps working.
   *
   * :return: The Guide, or null when procedures.json could not be loaded.
   */
  static async start() {
    try {
      const doc = await Guide.load(new URL("../procedures.json", import.meta.url).href);
      const guide = new Guide({
        doc,
        root: document,
        win: window,
        getPersona: () => "any",
        trailBox: document.querySelector("#hr-trail"),
        layout: true,
        site: "LabTrack",
      });
      App.page.attachGuide(guide);
      guide.bind(App.page);
      GuideBoot.startLinks(guide, doc);
      document.documentElement.dataset.guide = "ready";
      return guide;
    } catch (error) {
      document.documentElement.dataset.guide = "failed";
      console.error("HANDRAIL guide could not start", error);
      return null;
    }
  }
}

await GuideBoot.start();
