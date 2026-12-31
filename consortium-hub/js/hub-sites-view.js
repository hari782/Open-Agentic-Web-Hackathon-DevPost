/**
 * Draws the Hub's "Connected sites" cards. Everything is built with textContent, so nothing a
 * site publishes (its name, its procedures) can inject markup.
 */
export class HubSitesView {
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
   * One site's card: its name, its address, its state, and what it shares and never does.
   *
   * :param doc: The Document.
   * :param site: A site record from HubConnections.
   * :return: The card.
   */
  static card(doc, site) {
    const card = doc.createElement("article");
    card.className = "site-card";
    card.dataset.site = site.origin;
    card.dataset.status = site.status;
    const head = HubSitesView.el(doc, "h3", site.name);
    head.append(" ", HubSitesView.el(doc, "span", site.status, `status status-${site.status.replace(/\s+/g, "-")}`));
    card.append(head, HubSitesView.el(doc, "p", site.origin, "meta"));
    if (site.status === "connected") {
      card.append(HubSitesView.shares(doc, site));
    } else if (site.status === "refused") {
      card.append(HubSitesView.el(doc, "p", site.note, "site-note bad"));
    } else if (site.status === "checking") {
      card.append(HubSitesView.el(doc, "p", "Reading its public files…", "meta"));
    }
    card.append(HubSitesView.actions(doc, site));
    return card;
  }

  /**
   * What a connected site shares with the Hub, and what the Hub never does to it.
   *
   * :param doc: The Document.
   * :param site: A connected site.
   * :return: The element.
   */
  static shares(doc, site) {
    const box = doc.createElement("div");
    box.className = "shares";
    const titles = site.procedures.slice(0, 4).map((one) => one.title).join("; ");
    const count = site.procedures.length;
    let can;
    if (site.canGuide) {
      can = `Publishes ${count} how-to procedure${count === 1 ? "" : "s"}: ${titles}${count > 4 ? "; …" : ""}.`;
    } else if (site.accepts === false && count > 0) {
      can = `Connected, but this site does not accept questions from this Hub (${site.note}).`;
    } else {
      can = `Connected, but it gives no step-by-step help to other sites (${site.note || "no procedures"}).`;
    }
    box.append(HubSitesView.el(doc, "p", can));
    if (site.canGuide) {
      box.append(HubSitesView.el(doc, "p", HubSitesView.promise(site), "meta"));
    }
    return box;
  }

  /**
   * What the Hub says it does with a site. Only what the Hub itself does is stated, because the
   * Hub cannot see a site's code. For a site this Hub ships with, the sentence about what the
   * site shares is one the Hub's own tests check against that site's bridge. For any other site
   * it says only what the Hub asks and shows.
   *
   * :param site: A connected site that can guide.
   * :return: A sentence.
   */
  static promise(site) {
    const listed = site.accepts === true ? " Its bridge lists this Hub as allowed to ask." : " Whether its bridge lets this Hub ask is only known when you ask.";
    if (site.known) {
      return `Shares with the Hub: only how a task is done and a link to its own walkthrough, never records or notes. The Hub never edits it or signs anything on it.${listed}`;
    }
    return `The Hub only asks this site how a task is done, and shows up to 12 short steps it returns. It does not read what the site stores or change anything on it.${listed}`;
  }

  /**
   * The buttons on a card: connect or check again, and remove for a site the visitor added.
   *
   * :param doc: The Document.
   * :param site: A site record.
   * :return: The row.
   */
  static actions(doc, site) {
    const row = doc.createElement("div");
    row.className = "site-actions";
    const label = site.status === "connected" ? "Check again" : site.status === "checking" ? "Checking…" : "Connect";
    const connect = HubSitesView.el(doc, "button", label, "btn small");
    connect.type = "button";
    connect.dataset.siteAct = "connect";
    connect.dataset.origin = site.origin;
    connect.disabled = site.status === "checking";
    row.append(connect);
    if (!site.known) {
      const remove = HubSitesView.el(doc, "button", "Remove", "btn small ghost");
      remove.type = "button";
      remove.dataset.siteAct = "remove";
      remove.dataset.origin = site.origin;
      row.append(remove);
    }
    return row;
  }
}
