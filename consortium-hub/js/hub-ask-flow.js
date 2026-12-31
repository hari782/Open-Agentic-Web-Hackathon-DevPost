import { HubAsk } from "./hub-ask.js";
import { HubAskView } from "./hub-ask-view.js";
import { HubSitesView } from "./hub-sites-view.js";

/**
 * The Hub's ask box. A question goes through four steps, each visible: route it to a site (or
 * ask which one), show a consent card, send only after the visitor allows, then show the answer
 * with its link and a "why this answer" line. Nothing is sent before "Allow once".
 */
export class HubAskFlow {
  /**
   * :param options: {doc, root, ask}. ask is a HubAsk.
   */
  constructor(options) {
    this.doc = options.doc;
    this.root = options.root;
    this.ask = options.ask;
    this.pending = null;
    this.out = options.root.querySelector("#ask-out");
  }

  /**
   * Listen to the ask form and the buttons the flow draws.
   */
  start() {
    this.root.querySelector("#ask-form").addEventListener("submit", (event) => this.onAsk(event));
    this.out.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-ask-act]");
      if (button && this.pending) {
        this.onStep(button);
      }
    });
  }

  /**
   * Handle the ask form.
   *
   * :param event: The submit event.
   */
  onAsk(event) {
    event.preventDefault();
    const cleaned = HubAsk.clean(this.root.querySelector("#ask-text").value);
    if (!cleaned.ok) {
      this.say(cleaned.reason);
      return;
    }
    this.pending = { question: cleaned.question, chosen: null, site: null };
    this.next();
  }

  /**
   * Move on: refuse, ask which site, or show the consent card.
   */
  next() {
    const routed = this.ask.route(this.pending.question, this.pending.chosen);
    if (routed.refuse) {
      this.pending = null;
      this.say(routed.refuse);
      return;
    }
    if (routed.ask) {
      this.out.replaceChildren(HubAskView.choose(this.doc, routed.ask));
    } else {
      this.pending.site = routed.site;
      this.out.replaceChildren(HubAskView.consent(this.doc, this.ask.consentFor(routed.site, this.pending.question, routed.why)));
    }
    this.out.querySelector("button")?.focus();
  }

  /**
   * Handle a button in the flow: choose a site, allow, or decline.
   *
   * :param button: The button.
   */
  async onStep(button) {
    const act = button.dataset.askAct;
    if (act === "choose") {
      this.pending.chosen = button.dataset.origin;
      this.next();
    } else if (act === "decline") {
      const name = this.pending.site.name;
      this.pending = null;
      this.say(`Declined. Nothing was sent to ${name}.`);
    } else if (act === "allow") {
      const { site, question } = this.pending;
      this.pending = null;
      this.say(`Asking ${site.name}…`);
      this.out.replaceChildren(...HubAskView.result(this.doc, await this.ask.send(site, question)));
    }
  }

  /**
   * Show one plain sentence in the ask area.
   *
   * :param text: The sentence.
   */
  say(text) {
    this.out.replaceChildren(HubSitesView.el(this.doc, "p", text));
  }
}
