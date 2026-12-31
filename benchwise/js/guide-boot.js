import { App } from "./app.js";
import { Guide } from "../handrail/guide.js";
import { PlanRunner } from "../handrail/runner.js";
import { PlanCard } from "../handrail/plan-card.js";
import { LinkOpener } from "../handrail/link-opener.js";
import { Planners } from "../handrail/planners.js";

/**
 * Builds the guide and the plan machinery once the page exists and attaches them to the
 * page object, so the assistant's actions, the preview card and the tour all share them.
 */
export class GuideBoot {
  /**
   * Install the plan runner and draw the preview card. Works without procedures.json.
   */
  static startPlans() {
    PlanRunner.install(App.page);
    const box = document.querySelector("#plan-card");
    if (box) {
      const card = new PlanCard(App.page, box);
      App.page.onChange(() => card.render());
      card.render();
    }
  }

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
   * Load procedures.json, build the guide and attach it. A bad file is reported, never
   * used, and the rest of the page keeps working.
   *
   * :return: The Guide, or null when procedures.json could not be loaded.
   */
  static async start() {
    GuideBoot.startPlans();
    try {
      const doc = await Guide.load(new URL("../procedures.json", import.meta.url).href);
      const guide = new Guide({
        doc: doc,
        root: document,
        win: window,
        getPersona: () => App.page.getState().persona,
        trailBox: document.querySelector("#hr-trail"),
        layout: true,
        planners: Planners.create(App.page),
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
