import { HubData } from "./hub-data.js";

/**
 * The pieces of the keyless Hub demo that are drawn on screen. Everything is built with
 * textContent, so nothing Benchwise (or anyone) sends back can inject markup.
 */
export class HubDemoView {
  static LABEL = "Scripted demo, no AI model";

  /**
   * The button HTML for one deliverable, or nothing when it needs no help.
   *
   * :param item: A deliverable.
   * :param esc: The HTML escape function.
   * :return: HTML.
   */
  static button(item, esc) {
    if (item.status !== "needed" || !Object.hasOwn(HubData.ASKS, item.id)) {
      return "";
    }
    return `<div class="demo-ask" data-demo-for="${esc(item.id)}">
        <button type="button" class="btn small demo-btn" data-demo="ask" data-deliverable-id="${esc(item.id)}">Ask Benchwise how to provide this</button>
        <span class="demo-tag">${esc(HubDemoView.LABEL)}</span>
        <div class="demo-out" role="status" aria-live="polite"></div>
      </div>`;
  }

  /**
   * Make an element with text.
   *
   * :param doc: The Document.
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: Optional class.
   * :return: The element.
   */
  static el(doc, tag, text, className = "") {
    const node = doc.createElement(tag);
    node.textContent = text;
    if (className) {
      node.className = className;
    }
    return node;
  }

  /**
   * Build one of the consent card's buttons.
   *
   * :param doc: The Document.
   * :param action: The data-demo value.
   * :param label: The text.
   * :param primary: True for the main button.
   * :return: The button.
   */
  static choice(doc, action, label, primary) {
    const button = HubDemoView.el(doc, "button", label, primary ? "btn small primary" : "btn small ghost");
    button.type = "button";
    button.dataset.demo = action;
    return button;
  }

  /**
   * The consent card: where the question goes and exactly what is sent.
   *
   * :param doc: The Document.
   * :param partner: The partner origin from allowed_peers.
   * :param request: The fixed question.
   * :return: The card.
   */
  static consent(doc, partner, request) {
    const card = doc.createElement("div");
    card.className = "demo-consent";
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", "Consent to contact Benchwise");
    const row = doc.createElement("div");
    row.className = "demo-actions";
    row.append(HubDemoView.choice(doc, "allow", "Allow once", true), HubDemoView.choice(doc, "decline", "Decline", false));
    card.append(
      HubDemoView.el(doc, "p", "Contact Benchwise on your behalf?", "demo-title"),
      HubDemoView.el(doc, "p", `Where: ${partner}`),
      HubDemoView.el(doc, "p", `What will be sent: only this question, \u201c${request}\u201d`),
      HubDemoView.el(doc, "p", "Nothing else: no keys and no data from this page. No AI model is used. Benchwise answers with one of its published procedures, and this page builds the link itself."),
      row,
    );
    return card;
  }

  /**
   * The result: the procedure's steps and one link, which the caller built in code.
   *
   * :param doc: The Document.
   * :param answer: What Benchwise's find_procedure returned (used only for text).
   * :param link: The Procedure Link the Hub built.
   * :return: A list of elements.
   */
  static result(doc, answer, link) {
    const steps = doc.createElement("ol");
    steps.className = "demo-steps";
    for (const text of (Array.isArray(answer.steps) ? answer.steps : []).slice(0, 12)) {
      steps.append(HubDemoView.el(doc, "li", String(text).slice(0, 160)));
    }
    const anchor = HubDemoView.el(doc, "a", "Open the walkthrough");
    anchor.href = link;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    const holder = doc.createElement("p");
    holder.append(anchor);
    return [HubDemoView.el(doc, "p", `Benchwise: ${String(answer.title || answer.procedureId).slice(0, 80)}`, "demo-title"), steps, holder];
  }
}
