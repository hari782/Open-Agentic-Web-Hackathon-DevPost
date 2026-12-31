import { HubSitesView } from "./hub-sites-view.js";

/**
 * The pieces of the Hub's ask flow that are drawn: the consent card, the "which site?" prompt
 * and the answer. Everything is built with textContent, so nothing a site sends back can inject
 * markup.
 */
export class HubAskView {
  /**
   * The consent card: where the question goes and exactly what is sent.
   *
   * :param doc: The Document.
   * :param consent: From HubAsk.consentFor.
   * :return: The card.
   */
  static consent(doc, consent) {
    const el = HubSitesView.el;
    const card = doc.createElement("div");
    card.className = "demo-consent";
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", `Consent to contact ${consent.name}`);
    const row = doc.createElement("div");
    row.className = "demo-actions";
    for (const [act, label, primary] of [["allow", "Allow once", true], ["decline", "Decline", false]]) {
      const button = el(doc, "button", label, primary ? "btn small primary" : "btn small ghost");
      button.type = "button";
      button.dataset.askAct = act;
      row.append(button);
    }
    const reason = consent.why ? [el(doc, "p", `Why this site: ${consent.why}`, "meta")] : [];
    card.append(
      el(doc, "p", `Contact ${consent.name} on your behalf?`, "demo-title"),
      ...reason,
      el(doc, "p", `Where: ${consent.where}`),
      el(doc, "p", `What will be sent: only this question, \u201c${consent.sends}\u201d`),
      el(doc, "p", consent.neverSends),
      row,
    );
    return card;
  }

  /**
   * The "which site?" prompt, shown when several sites are connected and the question names none.
   *
   * :param doc: The Document.
   * :param sites: The connected sites.
   * :return: The element.
   */
  static choose(doc, sites) {
    const el = HubSitesView.el;
    const box = doc.createElement("div");
    box.className = "demo-consent";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Which site?");
    const row = doc.createElement("div");
    row.className = "demo-actions";
    for (const site of sites) {
      const button = el(doc, "button", site.name, "btn small");
      button.type = "button";
      button.dataset.askAct = "choose";
      button.dataset.origin = site.origin;
      row.append(button);
    }
    box.append(el(doc, "p", "Which site is this about?", "demo-title"), el(doc, "p", "More than one site is connected. Pick the one to ask. Nothing is sent until you agree on the next card."), row);
    return box;
  }

  /**
   * The answer: the steps, the link, and a line on why this answer.
   *
   * :param doc: The Document.
   * :param result: From HubAsk.send.
   * :return: A list of elements.
   */
  static result(doc, result) {
    const el = HubSitesView.el;
    if (result.kind !== "answer") {
      const out = [el(doc, "p", result.reason, result.kind === "error" ? "site-note bad" : "site-note")];
      if (result.canDo && result.canDo.length) {
        const list = doc.createElement("ul");
        for (const text of result.canDo) {
          list.append(el(doc, "li", text));
        }
        out.push(el(doc, "p", `What ${result.site} can do:`, "meta"), list);
      }
      return out;
    }
    const steps = doc.createElement("ol");
    steps.className = "demo-steps";
    for (const text of result.steps) {
      steps.append(el(doc, "li", text));
    }
    const anchor = el(doc, "a", `Open the guided walkthrough on ${result.site}`);
    anchor.href = result.link;
    // A walkthrough belongs on the other site, so it opens in a new tab and the Hub stays put.
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.className = "procedure-link";
    const holder = doc.createElement("p");
    holder.append(anchor);
    return [el(doc, "p", `${result.site}: ${result.title}`, "demo-title"), steps, holder, el(doc, "p", `Why this answer: ${result.why}`, "meta why")];
  }
}
