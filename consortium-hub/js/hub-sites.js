import { ProcedureSearch } from "../handrail/search.js";

/**
 * The Hub's list of sites it can talk to, and the one rule that decides whether a typed
 * address may be added at all. Pure functions with no DOM and no network, so every rule is
 * unit tested, including the hostile ones.
 *
 * A site can be added only if it is a plain web origin the visitor typed: http or https, no
 * user name or password, no path that could hide something, and not the Hub itself. Adding a
 * site never contacts it. Contact happens later, after the visitor agrees on a consent card.
 */
export class HubSites {
  /**
   * The sites the Hub ships knowing about. They are only a starting list: the visitor can add
   * any other site that publishes the HANDRAIL files.
   */
  static KNOWN = [
    { id: "benchwise", name: "Benchwise", note: "Lab notebook (demo site)" },
  ];

  static MAX_SITES = 8;

  /**
   * Turn what a visitor typed into one clean origin, or say why it cannot be used.
   *
   * :param text: What was typed, such as "https://labtrack.example/" or "localhost:8082".
   * :param self: The Hub's own origin, which can never be added as a partner.
   * :return: {ok: true, origin} or {ok: false, reason}.
   */
  static parse(text, self = "") {
    let raw = String(text ?? "").trim();
    if (raw === "") {
      return { ok: false, reason: "Type a site address, such as https://labtrack.example" };
    }
    if (raw.length > 200) {
      return { ok: false, reason: "That address is too long." };
    }
    if (/^(javascript|data|vbscript|mailto|blob|about|tel|file):/i.test(raw)) {
      return { ok: false, reason: "Only http and https sites can be added." };
    }
    // "localhost:8082" has a colon but no "://", so it is a host and a port, not a scheme.
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
      raw = `${/^(localhost|127\.0\.0\.1|\[::1\]|[a-z0-9-]+\.localhost)(:|\/|$)/i.test(raw) ? "http" : "https"}://${raw}`;
    }
    let url;
    try {
      url = new URL(raw);
    } catch {
      return { ok: false, reason: "That is not a web address." };
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { ok: false, reason: "Only http and https sites can be added." };
    }
    if (url.username || url.password) {
      return { ok: false, reason: "An address with a user name or password is never accepted." };
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".localhost");
    if (url.protocol === "http:" && !local) {
      return { ok: false, reason: "A site that is not on this computer must use https." };
    }
    if (url.search || url.hash) {
      return { ok: false, reason: "Give just the site's address, with no ? or # part." };
    }
    if (url.origin === self) {
      return { ok: false, reason: "That is this Hub itself." };
    }
    return { ok: true, origin: url.origin, local };
  }

  /**
   * Read what a site publishes about itself and say whether it can be used here. The Hub reads
   * only what the site chose to make public.
   *
   * :param origin: The site's origin.
   * :param manifest: The parsed agent-manifest.json, or null.
   * :return: {ok: true, name, networks} or {ok: false, reason}.
   */
  static describe(origin, manifest) {
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
      return { ok: false, reason: "That site does not publish an agent-manifest.json, so it is not an agent site." };
    }
    const networks = (Array.isArray(manifest.networks) ? manifest.networks : []).filter((one) => one && typeof one.name === "string");
    if (networks.length === 0) {
      return { ok: false, reason: "That site publishes no agent network." };
    }
    const brand = typeof manifest.brand === "string" && manifest.brand.trim() ? manifest.brand.trim().slice(0, 40) : new URL(origin).host;
    const shares = Array.isArray(manifest.actions?.agentTools) ? manifest.actions.agentTools.filter((name) => typeof name === "string").slice(0, 20) : [];
    return {
      ok: true,
      name: brand,
      networks: networks.map((one) => one.name.slice(0, 40)),
      hasBridge: typeof manifest.actions?.bridge === "string",
      publishes: shares,
    };
  }

  /**
   * Add a site to a list, refusing a duplicate and a list that has grown too long.
   *
   * :param sites: The current list.
   * :param entry: {origin, name, ...}.
   * :return: {ok: true, sites} or {ok: false, reason}.
   */
  static add(sites, entry) {
    if (sites.some((one) => one.origin === entry.origin)) {
      return { ok: false, reason: `${entry.name} is already in the list.` };
    }
    if (sites.length >= HubSites.MAX_SITES) {
      return { ok: false, reason: `At most ${HubSites.MAX_SITES} sites can be connected at once.` };
    }
    return { ok: true, sites: [...sites, entry] };
  }

  /**
   * The best published procedure of one site for a question, by the same search every site uses.
   * A question that holds a word the site lists as unsupported matches nothing.
   *
   * :param doc: The site's validated procedures document.
   * :param question: The visitor's question.
   * :return: {id, title, score} or null.
   */
  static matches(doc, question) {
    if (!doc || ProcedureSearch.unsupportedTerm(doc, question)) {
      return null;
    }
    return ProcedureSearch.rank(doc, question, 1)[0] || null;
  }

  /**
   * The sites a question names, such as "in LabTrack". A visitor says "Benchwise", not
   * "Benchwise Guide", so the whole name or its first word counts.
   *
   * :param sites: The connected sites.
   * :param question: The visitor's question.
   * :return: The named sites (possibly none).
   */
  static named(sites, question) {
    const text = String(question ?? "").toLowerCase();
    const called = (site) => [site.name.toLowerCase(), site.name.toLowerCase().split(/\s+/)[0]].filter((word) => word.length >= 4);
    const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return sites.filter((one) => called(one).some((word) => new RegExp(`\\b${escape(word)}\\b`).test(text)));
  }

  /**
   * Pick which site a question goes to, from what each site PUBLISHES. Nothing about a site is
   * written into this code. In order:
   *   1. The visitor's own pick wins. One connected site is simply used.
   *   2. A question that names a site goes to the sites it names (and only those).
   *   3. Of those left, a site that publishes a procedure matching the question is used. If
   *      only one does, it is chosen and the reason is given. If several do, the visitor is
   *      asked, and only about those. If none does, nobody is contacted at all.
   *
   * :param sites: The connected sites (each may carry its published `doc`).
   * :param question: The visitor's question.
   * :param chosen: The origin the visitor picked, or null.
   * :return: {site, why} to go ahead, {ask: [sites]} when the visitor must choose,
   *   {nomatch: [sites]} when no site publishes a match, or {none: true}.
   */
  static pick(sites, question, chosen = null) {
    const ready = sites.filter((one) => one.status === "connected");
    if (ready.length === 0) {
      return { none: true };
    }
    const picked = chosen ? ready.find((one) => one.origin === chosen) : null;
    if (picked) {
      return { site: picked };
    }
    const named = HubSites.named(ready, question);
    if (named.length === 1 && ready.length > 1) {
      return { site: named[0], why: `You named ${named[0].name}.` };
    }
    const pool = named.length > 1 ? named : ready;
    if (!pool.some((one) => one.doc)) {
      return pool.length === 1 ? { site: pool[0] } : { ask: pool };
    }
    const hits = pool.map((one) => ({ site: one, hit: HubSites.matches(one.doc, question) })).filter((one) => one.hit);
    if (hits.length === 0) {
      return { nomatch: pool };
    }
    if (hits.length === 1) {
      const only = ready.length === 1 ? "" : `${hits[0].site.name} is the only connected site that publishes a procedure for this: \u201c${hits[0].hit.title}\u201d.`;
      return { site: hits[0].site, why: only };
    }
    // Several sites publish something that fits. If one fits CLEARLY better (at least half as
    // strong again, and by a real margin), it is chosen and the reason says so, so a weak word
    // overlap such as "sample" does not make the visitor choose. A close call still asks.
    const ranked = [...hits].sort((a, b) => b.hit.score - a.hit.score);
    const [best, next] = ranked;
    if (best.hit.score >= next.hit.score * 1.5 && best.hit.score - next.hit.score >= 3) {
      return { site: best.site, why: `${best.site.name} is the clearly better match: \u201c${best.hit.title}\u201d. ${next.site.name} only fits weakly.` };
    }
    return { ask: hits.map((one) => one.site) };
  }
}
