import { ProcedureLinks } from "../handrail/links.js";
import { HubSites } from "./hub-sites.js";

/**
 * The Hub's "ask a connected site" flow, with no DOM. It decides what happens; the panel only
 * draws it. The rules that keep it safe live here:
 *   - nothing leaves the page before the visitor allows it on a consent card;
 *   - only the visitor's own question is sent (cut to 200 characters), never page data or keys;
 *   - the Procedure Link is built HERE from the procedure id the site named, and the link text
 *     the site sent back is never used;
 *   - a key (such as EXP-0412) goes into the link only if the visitor typed it in the question.
 */
export class HubAsk {
  static MAX_QUESTION = 200;

  /**
   * :param options: {connections, bridge}.
   *   connections: the HubConnections.
   *   bridge: async (origin, question) => the site's find_procedure answer. Tests pass a stub.
   */
  constructor(options) {
    this.connections = options.connections;
    this.bridge = options.bridge;
  }

  /**
   * Clean a question before anything is sent.
   *
   * :param text: What the visitor typed.
   * :return: {ok: true, question} or {ok: false, reason}.
   */
  static clean(text) {
    const question = String(text ?? "").replace(/\s+/g, " ").trim();
    if (question.length < 3) {
      return { ok: false, reason: "Type a question of at least 3 characters, such as: How do I create a notebook?" };
    }
    return { ok: true, question: question.slice(0, HubAsk.MAX_QUESTION) };
  }

  /**
   * Work out which site a question goes to, before any consent card.
   *
   * :param question: The cleaned question.
   * :param chosen: The origin the visitor picked, or null.
   * :return: {site} to go ahead, {ask: [sites]} when the visitor must choose, or {refuse: reason}.
   */
  route(question, chosen = null) {
    // Only sites that can really answer THIS Hub are candidates, exactly as the chat's
    // find_partner does. A site that refuses the Hub must never be offered, because the
    // visitor would only find that out after pressing Allow.
    const connected = this.connections.sites.filter((one) => one.status === "connected");
    const candidates = connected.filter((one) => one.canGuide);
    const refusing = HubSites.named(connected.filter((one) => !one.canGuide), question);
    if (refusing.length > 0 && HubSites.named(candidates, question).length === 0) {
      const one = refusing[0];
      const why = one.accepts === false ? "its bridge does not list this Hub as a site allowed to ask it" : (one.note || "no procedures");
      return { refuse: `${one.name} is connected, but it cannot answer questions from this Hub (${why}). The Hub will not guess.` };
    }
    const picked = HubSites.pick(candidates, question, chosen);
    if (picked.none) {
      return { refuse: connected.length === 0 ? "No site is connected yet. Connect one above, then ask again." : "No connected site can answer questions from this Hub. The cards above say why." };
    }
    if (picked.nomatch) {
      const names = picked.nomatch.map((one) => one.name).join(" and ");
      return { refuse: `${names} ${picked.nomatch.length === 1 ? "publishes" : "publish"} no procedure for that, so nobody was asked and nothing was sent. Try different words, or look at what each site publishes in the cards above.` };
    }
    if (picked.ask) {
      return { ask: picked.ask };
    }
    return { site: picked.site, why: picked.why || "" };
  }

  /**
   * What the consent card must show, exactly.
   *
   * :param site: The chosen site.
   * :param question: The cleaned question.
   * :param why: Why this site was chosen, when the Hub chose it (empty when the visitor did).
   * :return: {where, sends, neverSends, why}.
   */
  consentFor(site, question, why = "") {
    return {
      where: site.origin,
      name: site.name,
      sends: question,
      why,
      neverSends: "Nothing else: no keys, no data from this page, no earlier messages. No AI model is used.",
    };
  }

  /**
   * Send the question after the visitor allowed it, and turn the answer into something safe to
   * show. A site that is down, refuses, or answers oddly never produces a link.
   *
   * :param site: The chosen site.
   * :param question: The cleaned question.
   * :return: {kind: "answer", ...} or {kind: "none", reason} or {kind: "error", reason}.
   */
  async send(site, question) {
    let answer;
    try {
      answer = await this.bridge(site.origin, question);
    } catch (error) {
      return { kind: "error", site: site.name, reason: `${site.name} did not answer (${String(error?.message || error).slice(0, 120)}). Nothing was changed, and nothing was invented.` };
    }
    if (!answer || answer.found !== true) {
      const canDo = Array.isArray(answer?.canDo) ? answer.canDo.slice(0, 12).map((one) => String(one).slice(0, 80)) : [];
      return { kind: "none", site: site.name, reason: `${site.name} has no procedure for that. ${String(answer?.reason || "").slice(0, 160)}`.trim(), canDo };
    }
    return this.answer(site, question, answer);
  }

  /**
   * Build the shown answer, with a link made here.
   *
   * :param site: The chosen site.
   * :param question: The cleaned question.
   * :param answer: What the site returned.
   * :return: The answer to draw, or an error when the id is not valid.
   */
  answer(site, question, answer) {
    const key = HubAsk.keyFrom(question, answer);
    const link = ProcedureLinks.build(`${site.origin}/index.html`, String(answer.procedureId), key);
    if (!link) {
      return { kind: "error", site: site.name, reason: `${site.name} named a procedure with an invalid id, so no link was made.` };
    }
    return {
      kind: "answer",
      site: site.name,
      origin: site.origin,
      title: String(answer.title || answer.procedureId).slice(0, 80),
      steps: (Array.isArray(answer.steps) ? answer.steps : []).slice(0, 12).map((step) => String(step).slice(0, 160)),
      procedureId: String(answer.procedureId),
      key,
      link,
      why: `${site.name} matched your words against its own published procedures (no AI model). The Hub sent only your question, and built this link itself from the procedure id "${answer.procedureId}", never from text the site sent.`,
    };
  }

  /**
   * The key for the link: only one the visitor typed in the question, and only if it has the
   * shape of a key. A site cannot add a key the visitor never mentioned.
   *
   * :param question: The visitor's question.
   * :param answer: The site's answer.
   * :return: The key, or null.
   */
  static keyFrom(question, answer) {
    const wanted = String(answer?.link ?? "").match(/[#&]key=([^&]+)/)?.[1] ?? "";
    let key = "";
    try {
      key = decodeURIComponent(wanted);
    } catch {
      key = "";
    }
    const typed = String(question).toLowerCase().includes(key.toLowerCase());
    return key && ProcedureLinks.KEY.test(key) && typed ? key : null;
  }
}
