import { ProcedureLinks } from "../handrail/links.js";

/**
 * Guards the links in the Hub's chat. A partner's reply is data, not instructions, so any
 * link it contains is checked before it can be clicked:
 *   - a Procedure Link to the ONE partner the visitor agreed to is shown as a clear button;
 *   - a Procedure Link to any other origin, or one with extra parts, is replaced by the
 *     reason it was removed, so a manipulated reply cannot send the visitor elsewhere;
 *   - ordinary links are left alone but forced to open safely.
 */
export class LinkGuard {
  /**
   * :param partners: The origins a Procedure Link may point at. One origin (a string), a list, or
   *   a function that returns {origin: name} so sites the visitor adds later are included.
   * :param doc: The Document.
   * :param names: Optional {origin: name}, used for the button's words when partners is a string
   *   or a list.
   */
  constructor(partners, doc, names = {}) {
    this.partners = partners;
    this.doc = doc;
    this.names = names;
  }

  /**
   * The origins that are trusted right now, with the name to show for each.
   *
   * :return: {origin: name}.
   */
  trusted() {
    if (typeof this.partners === "function") {
      return this.partners();
    }
    const list = Array.isArray(this.partners) ? this.partners : [this.partners];
    return Object.fromEntries(list.filter(Boolean).map((origin) => [origin, this.names[origin] || "the partner site"]));
  }

  /**
   * Check one link against the trusted origins. A link is judged against the origin it names:
   * if that is not trusted, the reason says which origin it points at.
   *
   * :param link: The link text.
   * :return: {ok, url, procedureId, key, site} or {ok: false, reason}.
   */
  check(link) {
    const trusted = this.trusted();
    let origin = "";
    try {
      origin = new URL(String(link)).origin;
    } catch {
      return ProcedureLinks.validateForeign(link, Object.keys(trusted)[0] || "");
    }
    const match = Object.hasOwn(trusted, origin) ? origin : Object.keys(trusted)[0] || "";
    const checked = ProcedureLinks.validateForeign(link, match);
    return checked.ok ? { ...checked, site: trusted[origin] } : checked;
  }

  /**
   * Check every link under a node.
   *
   * :param root: The element to scan.
   * :return: {kept, removed} counts, for tests.
   */
  scan(root) {
    const result = { kept: 0, removed: 0 };
    for (const anchor of root.querySelectorAll("a[href]")) {
      if (anchor.dataset.guarded) {
        continue;
      }
      anchor.dataset.guarded = "1";
      anchor.rel = "noopener noreferrer";
      const href = anchor.getAttribute("href") || "";
      if (!href.includes("handrail=")) {
        anchor.target = "_blank";
        continue;
      }
      const checked = this.check(href);
      if (checked.ok) {
        this.markGood(anchor, checked);
        result.kept += 1;
      } else {
        this.replaceBad(anchor, checked.reason);
        result.removed += 1;
      }
    }
    this.scanText(root, result);
    return result;
  }

  /**
   * Check Procedure Links written as plain text. A model usually writes the address as text,
   * and the chat does not turn text into a link, so the visitor could not click it. An address
   * for the agreed partner becomes the same clear, guarded button as a real link; any other
   * address that looks like a Procedure Link is replaced by the reason, so it can never be
   * copied as a way to somewhere else. Ordinary addresses are left alone as plain text.
   *
   * :param root: The element to scan.
   * :param result: The {kept, removed} counts to add to.
   */
  scanText(root, result) {
    const walker = this.doc.createTreeWalker(root, 4);
    const found = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const inside = node.parentElement?.closest("a, .link-removed, script, style");
      if (!inside && node.nodeValue.includes("handrail=")) {
        found.push(node);
      }
    }
    for (const node of found) {
      this.replaceText(node, result);
    }
  }

  /**
   * Replace the Procedure Links inside one text node, keeping the words around them.
   *
   * :param node: The text node.
   * :param result: The counts to add to.
   */
  replaceText(node, result) {
    const text = node.nodeValue;
    const pieces = [];
    let last = 0;
    for (const match of text.matchAll(/https?:\/\/[^\s<>"'`]+/g)) {
      const url = match[0].replace(/[.,;:!?)\]*_]+$/, "");
      if (!url.includes("handrail=")) {
        continue;
      }
      pieces.push(this.doc.createTextNode(text.slice(last, match.index)));
      const checked = this.check(url);
      if (checked.ok) {
        const anchor = this.doc.createElement("a");
        anchor.href = checked.url;
        anchor.dataset.guarded = "1";
        anchor.rel = "noopener noreferrer";
        this.markGood(anchor, checked);
        pieces.push(anchor);
        result.kept += 1;
      } else {
        const note = this.doc.createElement("span");
        note.className = "link-removed";
        note.textContent = `[link removed: ${checked.reason}]`;
        pieces.push(note);
        result.removed += 1;
      }
      last = match.index + url.length;
    }
    if (pieces.length) {
      pieces.push(this.doc.createTextNode(text.slice(last)));
      node.replaceWith(...pieces);
    }
  }

  /**
   * Turn a valid Procedure Link into a clear call to action.
   *
   * :param anchor: The link.
   * :param checked: The validated link.
   */
  markGood(anchor, checked) {
    anchor.href = checked.url;
    anchor.target = "_blank";
    anchor.className = "procedure-link";
    anchor.textContent = `Open the guided walkthrough on ${checked.site || "the partner site"} →`;
    anchor.title = `Procedure ${checked.procedureId}${checked.key ? ` for ${checked.key}` : ""}. Opens on ${new URL(checked.url).origin}.`;
  }

  /**
   * Replace a refused link with the reason, as plain text.
   *
   * :param anchor: The link.
   * :param reason: Why it was removed.
   */
  replaceBad(anchor, reason) {
    const note = this.doc.createElement("span");
    note.className = "link-removed";
    note.textContent = `[link removed: ${reason}]`;
    anchor.replaceWith(note);
  }

  /**
   * Watch the chat and check every new link as it appears.
   *
   * :param root: The chat's message list.
   */
  watch(root) {
    this.scan(root);
    new MutationObserver(() => this.scan(root)).observe(root, { childList: true, subtree: true });
  }
}
