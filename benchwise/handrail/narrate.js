/**
 * Narration for screen readers. Guidance is announced through two live regions: polite for
 * progress, assertive for refusals. Each announcement replaces the last one, so a long
 * walkthrough never piles up a queue of stale sentences.
 */
export class Narrator {
  /**
   * :param doc: The Document.
   * :param win: The window.
   */
  constructor(doc, win) {
    this.polite = doc.querySelector("#status");
    this.assertive = doc.querySelector("#hr-live");
    this.win = win;
    this.last = "";
  }

  /**
   * Announce a sentence.
   *
   * :param text: The sentence.
   * :param urgent: True for refusals and anything that needs attention at once.
   */
  say(text, urgent = false) {
    const node = urgent ? this.assertive : this.polite;
    if (!node || text === this.last) {
      return;
    }
    this.last = text;
    node.textContent = "";
    this.win.setTimeout(() => {
      node.textContent = text;
    }, 30);
  }

  /**
   * Forget the last sentence, so the same one can be announced again.
   */
  reset() {
    this.last = "";
  }
}
