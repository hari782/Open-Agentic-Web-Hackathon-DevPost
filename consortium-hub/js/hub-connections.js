import { HubSites } from "./hub-sites.js";
import { HubConnect } from "./hub-connect.js";

/**
 * The Hub's list of sites and what state each is in: not connected, checking, connected or
 * refused. It holds only origins and what each site published about itself, never anything the
 * visitor typed in a question. Added sites are remembered in this browser as a list of origins,
 * so a reload re-checks them instead of trusting what was stored.
 */
export class HubConnections {
  static KEY = "handrail.hub.sites.v1";

  /**
   * :param options: {self, known, storage, fetchImpl}.
   *   self: the Hub's own origin.
   *   known: [{origin, name}] sites the Hub ships with (from its manifest).
   *   storage: a localStorage-like object, or null.
   *   fetchImpl: fetch, or a stand-in in tests.
   */
  constructor(options) {
    this.self = options.self;
    this.storage = options.storage || null;
    this.fetchImpl = options.fetchImpl || fetch;
    this.listeners = new Set();
    this.sites = (options.known || []).map((one) => ({ origin: one.origin, name: one.name, status: "not connected", known: true, procedures: [], canGuide: false, note: "" }));
    for (const origin of this.stored()) {
      if (!this.sites.some((site) => site.origin === origin)) {
        this.sites.push({ origin, name: new URL(origin).host, status: "not connected", known: false, procedures: [], canGuide: false, note: "" });
      }
    }
  }

  /**
   * Read the remembered origins, tolerating anything unexpected in storage.
   *
   * :return: A list of clean origins.
   */
  stored() {
    try {
      const data = JSON.parse(this.storage?.getItem(HubConnections.KEY) || "[]");
      return (Array.isArray(data) ? data : []).map((text) => HubSites.parse(text, this.self)).filter((one) => one.ok).map((one) => one.origin).slice(0, HubSites.MAX_SITES);
    } catch {
      return [];
    }
  }

  /**
   * Remember the origins of the sites the visitor added.
   */
  save() {
    try {
      this.storage?.setItem(HubConnections.KEY, JSON.stringify(this.sites.filter((site) => !site.known).map((site) => site.origin)));
    } catch {
      // Storage full or blocked: the list simply is not remembered.
    }
  }

  /**
   * Call a function whenever a site changes.
   *
   * :param listener: A function with no arguments.
   */
  onChange(listener) {
    this.listeners.add(listener);
  }

  /**
   * Tell the listeners.
   */
  changed() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /**
   * Check one site: read its two public files and record the outcome.
   *
   * :param origin: The site's origin.
   * :return: The site's record.
   */
  async connect(origin) {
    const site = this.sites.find((one) => one.origin === origin);
    if (!site) {
      return null;
    }
    site.status = "checking";
    site.note = "";
    this.changed();
    const result = await HubConnect.connect(origin, this.fetchImpl, this.self);
    if (result.ok) {
      // A site the Hub ships with keeps the Hub's own label for it (the same label the chat uses
      // on its consent card). A site the visitor added is called what it calls itself.
      const name = site.known ? site.name : result.site.name;
      Object.assign(site, { status: "connected", name, procedures: result.site.procedures, doc: result.site.doc, canGuide: result.site.canGuide, accepts: result.site.accepts, bridge: result.site.bridge, note: result.site.note });
    } else {
      Object.assign(site, { status: "refused", procedures: [], doc: null, canGuide: false, accepts: null, note: result.reason });
    }
    this.changed();
    return site;
  }

  /**
   * Add a site the visitor typed and check it. A bad address is refused before anything is
   * contacted.
   *
   * :param text: What was typed.
   * :return: {ok: true, site} or {ok: false, reason}.
   */
  async add(text) {
    const parsed = HubSites.parse(text, this.self);
    if (!parsed.ok) {
      return parsed;
    }
    const entry = { origin: parsed.origin, name: new URL(parsed.origin).host, status: "not connected", known: false, procedures: [], canGuide: false, note: "" };
    const added = HubSites.add(this.sites, entry);
    if (!added.ok) {
      return added;
    }
    this.sites = added.sites;
    this.save();
    return { ok: true, site: await this.connect(parsed.origin) };
  }

  /**
   * Remove a site the visitor added. The sites the Hub ships with stay in the list.
   *
   * :param origin: The site's origin.
   * :return: {ok: true} or a refusal.
   */
  remove(origin) {
    const site = this.sites.find((one) => one.origin === origin);
    if (!site || site.known) {
      return { ok: false, reason: "That site is part of the Hub and cannot be removed." };
    }
    this.sites = this.sites.filter((one) => one.origin !== origin);
    this.save();
    this.changed();
    return { ok: true };
  }

  /**
   * The names of the sites that are connected, by origin, so a link can be labelled.
   *
   * :return: {origin: name}.
   */
  names() {
    return Object.fromEntries(this.sites.filter((one) => one.status === "connected").map((one) => [one.origin, one.name]));
  }
}
