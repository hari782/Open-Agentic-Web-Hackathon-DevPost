/**
 * The spotlight: a glowing ring around the real control the guide is pointing at.
 *
 * It is decoration only. The ring ignores the pointer, never takes focus and never covers
 * the chat box, so the page stays fully usable and the conformance page driver can still
 * find and use the chat. It honours reduced motion, and it clears itself on Escape and
 * after a while.
 */
export class Spotlight {
  static AUTO_HIDE_MS = 45000;
  static WATCH_MS = 120;

  /**
   * :param doc: The Document.
   * :param win: The window.
   */
  constructor(doc, win) {
    this.doc = doc;
    this.win = win;
    this.rings = [];
    this.targets = [];
    this.timer = null;
    this.watch = null;
    this.frame = 0;
    this.reduced = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)").matches : false;
    this.follow = this.follow.bind(this);
    win.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        this.hide();
      }
    });
  }

  /**
   * Point the spotlight at one control, or at several when the person has to choose (for
   * example three "Open" buttons): scroll the first into view and draw a ring on each. With
   * several rings the page is not dimmed, because one dimming layer would also dim the
   * other controls the person may pick.
   *
   * :param target: A control, or a list of controls.
   * :param options: {scroll: false} to re-point after a redraw without moving the page.
   */
  show(target, options = {}) {
    this.hide();
    const list = (Array.isArray(target) ? target : [target]).filter(Boolean);
    if (list.length === 0) {
      return;
    }
    this.targets = list;
    for (const element of list) {
      const ring = this.doc.createElement("div");
      ring.className = list.length > 1 ? "hr-halo multi" : "hr-halo";
      ring.setAttribute("aria-hidden", "true");
      this.doc.body.append(ring);
      this.rings.push(ring);
    }
    if (options.scroll !== false) {
      // An instant jump, not a smooth scroll: a smooth scroll takes about a second, and for
      // that second the ring would float beside a control that is still moving. The word is
      // "instant", not "auto": "auto" defers to the page's CSS, and styles.css asks for smooth.
      list[0].scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    }
    this.place();
    this.win.addEventListener("scroll", this.follow, true);
    this.win.addEventListener("resize", this.follow);
    // Anything else can move a control too: the trail above it grows, a panel opens, fonts
    // settle. So the ring is re-placed on every animation frame, with a timer as a backstop
    // for a background tab, where browsers pause animation frames.
    this.loop();
    this.watch = this.win.setInterval(() => this.place(), Spotlight.WATCH_MS);
    this.timer = this.win.setTimeout(() => this.hide(), Spotlight.AUTO_HIDE_MS);
  }

  /**
   * Keep placing the rings once per frame while any ring exists.
   */
  loop() {
    if (this.frame || this.rings.length === 0) {
      return;
    }
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0;
      this.place();
      this.loop();
    });
  }

  /**
   * Remove every ring.
   */
  hide() {
    for (const ring of this.rings) {
      ring.remove();
    }
    this.rings = [];
    this.targets = [];
    this.win.clearTimeout(this.timer);
    this.win.clearInterval(this.watch);
    if (this.frame) {
      this.win.cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.win.removeEventListener("scroll", this.follow, true);
    this.win.removeEventListener("resize", this.follow);
  }

  /**
   * Re-place the rings when the page scrolls or resizes. This is done at once, not on the
   * next animation frame: a browser throttles animation frames in a background or hidden
   * tab, and a ring left behind after a smooth scroll points at the wrong control. Scroll
   * events are already limited to one per frame, and placing a ring is a few reads.
   */
  follow() {
    this.place();
  }

  /**
   * Put each ring around its target's current box.
   */
  place() {
    const pad = 8;
    this.rings.forEach((ring, index) => {
      const target = this.targets[index];
      // A control that left the page, or is hidden (a closed panel, a redrawn list), has no box.
      // The ring must not stay frozen where it was: it is hidden until the control is back.
      const gone = !target || !target.isConnected || target.getClientRects().length === 0;
      ring.hidden = gone;
      if (gone) {
        return;
      }
      const box = target.getBoundingClientRect();
      Object.assign(ring.style, {
        left: `${box.left - pad}px`,
        top: `${box.top - pad}px`,
        width: `${box.width + pad * 2}px`,
        height: `${box.height + pad * 2}px`,
      });
    });
  }

  /**
   * Whether a ring is showing, for tests and the tour.
   *
   * :return: True when at least one ring exists.
   */
  active() {
    return this.rings.length > 0;
  }

  /**
   * The first ring, kept so older code and tests can still read one ring.
   *
   * :return: The element, or null.
   */
  get ring() {
    return this.rings[0] || null;
  }
}
