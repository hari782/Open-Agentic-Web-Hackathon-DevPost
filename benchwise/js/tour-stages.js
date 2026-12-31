import { SignDialog } from "./sign-dialog.js";
import { ProcedureLinks } from "../handrail/links.js";

/**
 * The page-side stages of the scripted tour, which the tour cannot reach by itself: the
 * sign-off question, the Worn Paths replay, a real Procedure Link and the way to the Hub.
 * Each returns what happened. None of them signs, saves or approves anything.
 */
export class TourStages {
  /**
   * Show the page's own sign-off question for the experiment waiting for the witness, hold
   * it, then answer "Don't sign". Nothing is ever signed.
   *
   * :param page: The BenchPage.
   * :param hold: How long to keep the question up, in ms.
   * :return: What happened.
   */
  static async signDialog(page, hold) {
    page.setPersona("witness");
    page.openView("experiment", "EXP-0398");
    const experiment = page.getState().experiments.find((one) => one.id === "EXP-0398");
    const check = page.checkSignOff({ experimentId: "EXP-0398", expectedVersion: experiment.version });
    if (!check.ok) {
      page.setPersona("scientist");
      return { ok: false, reason: check.reason };
    }
    const asked = SignDialog.ask(document, check.experiment);
    await new Promise((resolve) => window.setTimeout(resolve, hold));
    SignDialog.dismiss(document);
    const confirmed = await asked;
    page.setPersona("scientist");
    return { ok: true, asked: true, signed: confirmed };
  }

  /**
   * Play the Worn Paths replay and wait for it to finish.
   *
   * :param page: The BenchPage.
   * :return: What happened.
   */
  static async worn(page) {
    const { WornBoot } = await import("./worn-boot.js");
    if (!WornBoot.worn) {
      return { skipped: true, hook: "worn" };
    }
    page.openView("dashboard");
    await WornBoot.worn.startReplay();
    return { ok: true, replayed: true };
  }

  /**
   * Put a real Procedure Link in the address bar. The page's own link opener then starts the
   * walkthrough, exactly as if someone had pasted the link.
   *
   * :param page: The BenchPage.
   * :return: What happened.
   */
  static async link(page) {
    page.openView("dashboard");
    const link = ProcedureLinks.build(window.location.href, "log_assay_entry", "EXP-0412");
    window.location.hash = new URL(link).hash;
    await new Promise((resolve) => window.setTimeout(resolve, 250));
    return { ok: true, link: window.location.hash };
  }

  /**
   * Offer the way over to the Consortium Hub. Its origin comes from this site's own list of
   * allowed callers, never from a model or the page.
   *
   * :param bar: The caption bar.
   * :return: What happened.
   */
  static async hub(bar) {
    const response = await fetch(new URL("../bridge/bridge-callers.json", import.meta.url));
    const callers = (await response.json()).callers || [];
    const hub = callers.find((origin) => /^https?:\/\//.test(origin));
    if (!hub) {
      return { skipped: true, hook: "hub" };
    }
    const anchor = document.createElement("a");
    anchor.href = new URL("/", hub).href;
    anchor.className = "tour-link";
    anchor.textContent = "Open the Consortium Hub →";
    bar.querySelector("#tour-extra").replaceChildren(anchor);
    return { ok: true, hub: anchor.href };
  }

  /**
   * Undo what the tour left on screen.
   */
  static cleanup() {
    SignDialog.dismiss(document);
    if (window.location.hash.includes("handrail=")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      const banner = document.querySelector("#link-banner");
      if (banner) {
        banner.hidden = true;
        banner.textContent = "";
      }
    }
    import("./worn-boot.js").then(({ WornBoot }) => WornBoot.worn?.stopReplay());
  }
}
