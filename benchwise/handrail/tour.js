import { TourScript } from "./tour-script.js";

/**
 * The scripted tour: a keyless, model-free walkthrough for a visitor with no API key.
 *
 * It is honest about what it is. The button and every caption say "Scripted tour, no AI
 * model". It plays a fixed script (TourScript) through the REAL guide, so every highlight
 * comes from the real gate checking the real page, and it ends on a request the notebook
 * cannot do, which the gate refuses on screen.
 *
 * Data safety: the tour starts from fresh demo data, so its story always works, and it puts
 * the visitor's own notebook, screen and pending plan back exactly when it ends or is
 * stopped. It never signs, saves, approves a plan or presses a control for the visitor.
 *
 * Stages that need the page (the sign-off question, Worn Paths, a Procedure Link, the Hub)
 * come from "hooks" the page gives in, so this file stays free of the page's own modules.
 */
export class Tour {
  /**
   * The script, kept here so tests can read it.
   */
  static SCRIPT = TourScript.BEATS;
  static MS_PER_WORD = 330;
  static MAX_HOLD_MS = 9000;

  /**
   * :param options: {page, win, delay, hooks}.
   *   delay: the pause between beats, in ms.
   *   hooks: {signDialog, worn, link, hub}: each an async function (page) => result|undefined.
   *     A missing hook is skipped and reported, never faked.
   */
  constructor(options) {
    this.page = options.page;
    this.win = options.win;
    this.delay = options.delay ?? 3800;
    this.perWord = options.perWord ?? Tour.MS_PER_WORD;
    this.hooks = options.hooks || {};
    this.running = false;
    this.token = 0;
    this.saved = null;
    this.paused = false;
  }

  /**
   * Run the whole tour.
   *
   * :param onCaption: Called with each caption, so the page can show it.
   * :return: The list of beats with what happened, for tests.
   */
  async run(onCaption = () => {}) {
    this.stop();
    const mine = this.token;
    this.running = true;
    this.saved = this.page.takeSnapshot();
    this.page.resetDemo();
    this.page.plans?.cancel();
    const report = [];
    try {
      for (const beat of Tour.SCRIPT) {
        if (mine !== this.token) {
          break;
        }
        onCaption(beat.caption);
        report.push({ caption: beat.caption, result: await this.play(beat) });
        await this.pause(beat.caption);
      }
    } finally {
      if (mine === this.token) {
        this.finish();
      }
    }
    return report;
  }

  /**
   * Play one beat through the real page and guide.
   *
   * :param beat: A script entry.
   * :return: What happened.
   */
  async play(beat) {
    if (beat.hook) {
      return this.hook(beat.hook);
    }
    if (beat.go) {
      return this.page.openView(beat.go);
    }
    if (beat.plan) {
      return this.page.proposePlan(TourScript.PLAN);
    }
    if (beat.open) {
      this.page.openView("experiment", beat.open);
    }
    const found = this.page.findProcedure(beat.ask);
    if (found.refused) {
      return { refused: true, code: found.code, reason: found.reason };
    }
    return this.page.showStep({ procedureId: found.candidates[0].id, step: beat.step, key: beat.key });
  }

  /**
   * Run a stage the page provides. A stage the page does not provide is reported as skipped.
   *
   * :param name: signDialog, worn, link or hub.
   * :return: The hook's result, or {skipped: true}.
   */
  async hook(name) {
    const run = Object.hasOwn(this.hooks, name) ? this.hooks[name] : null;
    if (!run) {
      return { skipped: true, hook: name };
    }
    try {
      return (await run(this.page)) ?? { ok: true };
    } catch (error) {
      return { ok: false, reason: String(error?.message || error) };
    }
  }

  /**
   * How long a caption stays up: long enough to read it. `delay` is the floor (and the whole
   * wait in tests that set it small); a caption adds about 330 ms per word on top, capped.
   *
   * :param caption: The caption text.
   * :return: Milliseconds.
   */
  hold(caption) {
    if (this.delay <= 50) {
      return this.delay;
    }
    const words = String(caption || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.min(Math.max(this.delay, words * this.perWord), Tour.MAX_HOLD_MS);
  }

  /**
   * Wait between beats. The wait is spent in small steps so Pause can hold the tour still, and
   * Stop ends it at once.
   *
   * :param caption: The caption being read.
   * :return: A promise.
   */
  async pause(caption = "") {
    const mine = this.token;
    let left = this.hold(caption);
    while (left > 0 && mine === this.token) {
      const slice = Math.min(left, 100);
      await new Promise((resolve) => this.win.setTimeout(resolve, slice));
      left -= this.paused ? 0 : slice;
    }
  }

  /**
   * Hold the tour still on this caption, or let it carry on.
   *
   * :param on: True to pause, false to resume.
   */
  setPaused(on) {
    this.paused = Boolean(on);
  }

  /**
   * Put everything back as the visitor had it, and clear the guidance.
   */
  finish() {
    this.running = false;
    this.paused = false;
    this.page.guide?.stop();
    this.hooks.cleanup?.(this.page);
    if (this.saved) {
      this.page.restoreSnapshot(this.saved);
      this.saved = null;
    }
  }

  /**
   * Stop the tour and put the visitor's notebook back.
   */
  stop() {
    const wasRunning = this.running;
    this.token += 1;
    if (wasRunning) {
      this.finish();
    }
  }
}
