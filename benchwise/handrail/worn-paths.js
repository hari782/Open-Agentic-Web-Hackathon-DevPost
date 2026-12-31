import { PathStore } from "./path-store.js";
import { ShortcutRunner } from "./shortcut.js";
import { WornView } from "./worn-view.js";

/**
 * The Worn Paths controller: records the person's own clicks as published intent ids,
 * shows an offer once a path repeats, and runs it through the page's own methods.
 *
 * Only trusted clicks (a real person) count. The assistant, the tour and the red-team panel
 * never call a click, so they can never become a "habit".
 */
export class WornPaths {
  /**
   * The routine the recorded practice sessions repeat: open Experiments, open one, press Log
   * entry. Three steps, the kind of thing a scientist does every morning.
   */
  static ROUTINE = ["nav.experiments", "experiment.open", "entry.log"];
  static SESSIONS = 3;

  /**
   * :param options: {page, root, box, doc (procedures), storage, timing}.
   *   timing: {step, session} in ms, how long the replay shows each step and each gap.
   */
  constructor(options) {
    this.page = options.page;
    this.root = options.root;
    this.box = options.box;
    this.doc = options.doc;
    this.intents = options.doc.intents || {};
    this.store = new PathStore(this.intents, options.storage);
    this.timing = { step: 420, session: 650, ...(options.timing || {}) };
    this.demo = null;
    this.lastHtml = null;
    this.progress = null;
    this.replayToken = 0;
    this.open = false;
    this.used = null;
    this.byTarget = new Map(Object.entries(this.intents).map(([name, intent]) => [intent.target, name]));
    this.box.addEventListener("click", (event) => this.onPanel(event));
    this.root.addEventListener("click", (event) => this.onPage(event), true);
    // The panel follows the screen: the opt-in banner belongs on the Dashboard only.
    this.page.onChange(() => this.render());
  }

  /**
   * A readable name for an intent, from the site's own published label.
   *
   * :param name: The intent id.
   * :return: A label.
   */
  label(name) {
    const intent = this.intents[name];
    if (intent && intent.label) {
      return intent.label;
    }
    const target = intent ? this.doc.targets[intent.target] : null;
    return target ? target.label.replace(/ \(left menu\)| button$/i, "") : name;
  }

  /**
   * Record a real click on a marked control as an intent, or as a break in the flow.
   *
   * :param event: The click event, seen before the page's own handler.
   */
  onPage(event) {
    if (!event.isTrusted || this.box.contains(event.target)) {
      return;
    }
    const button = event.target.closest("button[data-handrail]");
    if (!button) {
      return;
    }
    const name = this.byTarget.get(button.dataset.handrail);
    this.used = null;
    if (name) {
      this.store.record(name);
    } else {
      this.store.breakRun();
    }
    window.setTimeout(() => this.render(), 0);
  }

  /**
   * Handle the panel's own buttons.
   *
   * :param event: The click event.
   */
  onPanel(event) {
    const button = event.target.closest("button[data-worn]");
    if (!button) {
      return;
    }
    const action = button.dataset.worn;
    const live = this.demo || this.store;
    if (action === "on") this.store.optIn();
    else if (action === "never") this.leave(live);
    else if (action === "dismiss") live.dismiss(live.suggestion().key);
    else if (action === "run") this.run(live.suggestion());
    else if (action === "delete") this.store.deleteAll();
    else if (action === "toggle") this.open = !this.open;
    else if (action === "replay") this.startReplay();
    this.render();
  }

  /**
   * "Never": a demo is simply closed; the person's own learning is switched off and wiped.
   *
   * :param live: The store the button applies to.
   */
  leave(live) {
    if (live === this.demo) {
      this.stopReplay();
    } else {
      this.store.never();
    }
  }

  /**
   * Close the replay and forget it. A replay that is still running stops at its next step. The
   * panel is redrawn at once: without that, the "recorded demo" card stayed on the Dashboard
   * after the tour ended, because nothing else asked the panel to redraw.
   */
  stopReplay() {
    this.replayToken += 1;
    this.demo?.deleteAll();
    this.demo = null;
    this.progress = null;
    this.render();
  }

  /**
   * Run a shortcut through the page's own methods and tell the person what happened.
   *
   * :param suggestion: The offer, or null.
   */
  run(suggestion) {
    if (!suggestion) {
      return;
    }
    const result = ShortcutRunner.run(this.page, suggestion.steps, this.intents);
    const node = this.root.querySelector("#status");
    node.textContent = result.ok ? `Done. ${result.ran} steps in one click.` : `Stopped. ${result.reason}`;
    if (this.demo) {
      this.stopReplay();
      return;
    }
    // The offer has been used, so it goes away until the person does something else. The habit
    // is still remembered. The cursor goes to the first field of whatever form the shortcut
    // opened, so the person can type at once.
    this.used = suggestion.key;
    window.requestAnimationFrame(() => {
      this.root.querySelector("form[data-form]:not([hidden]) input, form[data-form]:not([hidden]) select")?.focus();
    });
  }

  /**
   * Wait a while, in the page's own timer.
   *
   * :param ms: Milliseconds.
   * :return: A promise.
   */
  pause(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  /**
   * Replay three recorded practice sessions through the REAL detector, one step at a time,
   * so the person can watch the habit being noticed: each step lights up, each session is
   * counted, and the offer appears when the routine has been seen three times. It uses the
   * separate replay namespace, so it never touches the person's own history.
   */
  async startReplay() {
    this.stopReplay();
    const mine = this.replayToken;
    this.demo = new PathStore(this.intents, this.store.storage, true);
    this.demo.deleteAll();
    for (let session = 1; session <= WornPaths.SESSIONS; session += 1) {
      this.progress = { session, steps: [] };
      for (const name of WornPaths.ROUTINE) {
        if (mine !== this.replayToken) {
          return;
        }
        this.demo.record(name);
        this.progress.steps.push(name);
        this.render();
        await this.pause(this.timing.step);
      }
      if (mine !== this.replayToken) {
        return;
      }
      this.demo.breakRun();
      await this.pause(this.timing.session);
    }
    if (mine === this.replayToken) {
      this.progress = null;
      this.render();
    }
  }

  /**
   * Redraw the panel. The offer shows on every screen, because it is useful wherever the
   * person is. The opt-in banner, the status line and the replay button show on the
   * Dashboard only, so the other screens stay uncluttered and the question is asked once.
   */
  render() {
    const labels = (name) => this.label(name);
    const live = this.demo || this.store;
    const found = live.suggestion();
    // An offer the person just used stays hidden until they do something else.
    const offer = found && !this.demo && found.key === this.used ? null : found;
    const onDashboard = this.page.ui.view === "dashboard";
    let html = "";
    if (this.progress) {
      // While the recorded sessions play, the progress card stays up. An offer made halfway
      // through the third session would be the routine minus its last step.
      html = WornView.replaying(this.progress, WornPaths.SESSIONS, labels);
    } else if (offer) {
      html = WornView.offer(offer, labels, Boolean(this.demo));
    } else if (onDashboard) {
      const data = this.store.load();
      html = !data.consent && !data.never ? WornView.banner() : WornView.status(this.store.summary(), labels, this.open);
    }
    if (onDashboard && !this.progress) {
      html += WornView.replayButton();
    }
    if (this.lastHtml !== html) {
      this.lastHtml = html;
      this.box.innerHTML = html;
    }
  }
}
