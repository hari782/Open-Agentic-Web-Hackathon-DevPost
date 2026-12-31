import { HubSitesView } from "./hub-sites-view.js";

/**
 * The Hub's "Connected sites" panel: the site cards and the "Add a site" form. It owns those
 * events and calls HubConnections (what is connected). The ask box is HubAskFlow.
 */
export class HubPanel {
  /**
   * :param options: {doc, root, connections}.
   */
  constructor(options) {
    this.doc = options.doc;
    this.root = options.root;
    this.connections = options.connections;
    this.q = (selector) => this.root.querySelector(selector);
  }

  /**
   * Listen to the cards' buttons and the form, and draw the first time.
   */
  start() {
    this.connections.onChange(() => this.draw());
    this.root.addEventListener("click", (event) => this.onClick(event));
    this.q("#site-form").addEventListener("submit", (event) => this.onAdd(event));
    this.draw();
  }

  /**
   * Draw the site cards and the ask box's availability.
   */
  draw() {
    this.q("#site-list").replaceChildren(...this.connections.sites.map((site) => HubSitesView.card(this.doc, site)));
    const ready = this.connections.sites.filter((site) => site.status === "connected").length;
    this.q("#site-summary").textContent = ready === 0 ? "No site is connected yet." : `${ready} site${ready === 1 ? "" : "s"} connected.`;
    this.q("#ask-text").disabled = ready === 0;
    this.q("#ask-go").disabled = ready === 0;
    this.doc.documentElement.dataset.hubsites = String(ready);
  }

  /**
   * Handle a click on a card's Connect, Check again or Remove button.
   *
   * :param event: The click event.
   */
  onClick(event) {
    const button = event.target.closest("button[data-site-act]");
    if (!button) {
      return;
    }
    if (button.dataset.siteAct === "connect") {
      this.connections.connect(button.dataset.origin);
    } else {
      this.connections.remove(button.dataset.origin);
    }
  }

  /**
   * Handle the "Add a site" form.
   *
   * :param event: The submit event.
   */
  async onAdd(event) {
    event.preventDefault();
    const input = this.q("#site-input");
    const message = this.q("#site-message");
    message.textContent = "Checking…";
    const result = await this.connections.add(input.value);
    if (result.ok) {
      message.textContent = result.site.status === "connected" ? `${result.site.name} is connected.` : `Added, but not connected: ${result.site.note}`;
      input.value = "";
    } else {
      message.textContent = result.reason;
    }
  }
}
