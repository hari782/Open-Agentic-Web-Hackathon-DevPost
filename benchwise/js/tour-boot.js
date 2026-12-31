import { App } from "./app.js";
import { Tour } from "../handrail/tour.js";
import { TourStages } from "./tour-stages.js";

/**
 * Adds the "Take the tour" button, with its honest label, and the caption bar. The tour
 * needs no key and no model, which is what a judge without a key gets. The page-side stages
 * (sign-off question, Worn Paths, Procedure Link, Hub) live in TourStages.
 */
export class TourBoot {
  /**
   * How long each caption stays up. A test may set window.__tourDelay to a number of
   * milliseconds to run the same tour fast.
   *
   * :return: Milliseconds.
   */
  static delay() {
    return typeof window.__tourDelay === "number" ? window.__tourDelay : 3800;
  }

  /**
   * Build the button and the caption bar, and wire them.
   */
  static start() {
    const host = document.querySelector(".hero-cta");
    if (!host) {
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn tour";
    button.id = "take-tour";
    button.dataset.handrail = "cta_tour";
    button.innerHTML = "▶ Take the guided tour <small>Scripted tour, no AI model</small>";
    host.append(button);
    const bar = document.createElement("div");
    bar.id = "tour-bar";
    bar.className = "tour-bar";
    bar.hidden = true;
    bar.setAttribute("role", "status");
    bar.innerHTML = '<span class="tour-badge">Scripted tour · no AI model</span><p id="tour-caption"></p><span id="tour-extra"></span><button type="button" class="btn small ghost" id="tour-pause" aria-pressed="false">Pause</button><button type="button" class="btn small ghost" id="tour-stop">Stop tour</button>';
    document.body.append(bar);
    button.addEventListener("click", () => TourBoot.play(bar));
    bar.querySelector("#tour-pause").addEventListener("click", () => TourBoot.togglePause(bar));
    bar.querySelector("#tour-stop").addEventListener("click", () => {
      TourBoot.tour?.stop();
      TourBoot.resetPause(bar);
      bar.hidden = true;
    });
  }

  /**
   * Pause or resume the tour. A paused tour holds its caption and its halo where they are.
   *
   * :param bar: The caption bar.
   */
  static togglePause(bar) {
    const button = bar.querySelector("#tour-pause");
    const on = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(on));
    button.textContent = on ? "Resume" : "Pause";
    TourBoot.tour?.setPaused(on);
  }

  /**
   * Put the Pause button back to its starting state.
   *
   * :param bar: The caption bar.
   */
  static resetPause(bar) {
    const button = bar.querySelector("#tour-pause");
    button.setAttribute("aria-pressed", "false");
    button.textContent = "Pause";
  }

  /**
   * The stages the page provides to the tour.
   *
   * :param bar: The caption bar, for the link to the Hub.
   * :return: The hooks object.
   */
  static hooks(bar) {
    return {
      signDialog: (page) => TourStages.signDialog(page, Math.min(TourBoot.delay(), 3500)),
      worn: (page) => TourStages.worn(page),
      link: (page) => TourStages.link(page),
      hub: () => TourStages.hub(bar),
      cleanup: () => TourStages.cleanup(),
    };
  }

  /**
   * Run the tour, scrolling to the notebook first so the halo is visible.
   *
   * :param bar: The caption bar.
   */
  static async play(bar) {
    TourBoot.tour?.stop();
    // A test that sets its own delay wants exactly that delay, so no reading time is added.
    const perWord = typeof window.__tourDelay === "number" ? 0 : undefined;
    TourBoot.tour = new Tour({ page: App.page, win: window, delay: TourBoot.delay(), perWord, hooks: TourBoot.hooks(bar) });
    TourBoot.resetPause(bar);
    // An instant jump, not a smooth scroll, so the halo never chases a moving page. "instant",
    // not "auto": "auto" defers to the page's CSS, which asks for smooth.
    document.querySelector("#app")?.scrollIntoView({ behavior: "instant", block: "start" });
    bar.hidden = false;
    bar.querySelector("#tour-extra").replaceChildren();
    const caption = bar.querySelector("#tour-caption");
    await TourBoot.tour.run((text) => {
      caption.textContent = text;
    });
    TourBoot.resetPause(bar);
    caption.textContent = "That was the scripted tour. Your own notebook is back as you left it. To try a real model, add your key under AI model settings and ask anything.";
  }
}

TourBoot.start();
