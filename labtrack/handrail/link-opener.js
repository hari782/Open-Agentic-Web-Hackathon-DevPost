import { ProcedureLinks } from "./links.js";

/**
 * Opens a Procedure Link: when the page loads (or the address changes) with a valid
 * #handrail=... fragment, it starts that walkthrough on THIS site.
 *
 * A link can only name a published procedure and a key. It cannot carry steps, so the gate
 * still checks every step against the live page. A bad link is refused with a reason shown
 * on screen, and nothing starts. Opening a link never clicks, types or saves anything.
 */
export class LinkOpener {
  /**
   * :param options: {page, win, guide, doc, banner}.
   */
  constructor(options) {
    this.page = options.page;
    this.win = options.win;
    this.guide = options.guide;
    this.doc = options.doc;
    this.banner = options.banner;
  }

  /**
   * Handle the current address. Safe to call on load and on every hash change.
   *
   * :return: {opened: true, ...}, {opened: false, link: false} when there is no link, or
   *   {opened: false, link: true, reason} for a refused link.
   */
  open() {
    const parsed = ProcedureLinks.parse(this.win.location.hash, this.doc);
    if (!parsed.ok) {
      if (parsed.link) {
        this.say(`Procedure Link refused. ${parsed.reason}`, true);
        return { opened: false, link: true, reason: parsed.reason };
      }
      return { opened: false, link: false };
    }
    const first = this.firstStep(parsed);
    this.say(`Opened a Procedure Link: ${this.doc.procedures[parsed.procedureId].title}.`, false);
    return { opened: true, procedureId: parsed.procedureId, key: parsed.key, first };
  }

  /**
   * Show step 1 of the linked procedure. If the gate refuses it, the refusal is shown, and
   * no later step is substituted: a link starts at the start.
   *
   * :param parsed: {procedureId, key}.
   * :return: The result of showing step 1.
   */
  firstStep(parsed) {
    if (parsed.key && this.page.getState().experiments.some((experiment) => experiment.id === parsed.key)) {
      this.page.openView("experiment", parsed.key);
    }
    return this.guide.showStep(parsed.procedureId, 1, parsed.key ?? undefined);
  }

  /**
   * Tell the person what happened, in the trail and for screen readers.
   *
   * :param text: A sentence.
   * :param urgent: True for a refusal.
   */
  say(text, urgent) {
    this.guide.narrator.say(text, urgent);
    if (this.banner) {
      this.banner.hidden = false;
      this.banner.classList.toggle("refused", urgent);
      this.banner.textContent = text;
    }
  }
}
