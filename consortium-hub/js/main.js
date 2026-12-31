import { HubApp } from "./app.js";
import { HubDemoView } from "./hub-demo-view.js";

/**
 * Draws the Hub's deliverables from the page object's state.
 */
class HubView {
  /**
   * Escape text for safe insertion into HTML.
   *
   * :param value: Any value.
   * :return: The escaped string.
   */
  static esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  }

  /**
   * Draw every deliverable card.
   */
  static render() {
    const state = HubApp.page.getState();
    document.querySelector("#deliverable-list").innerHTML = state.deliverables.map((item) => `
      <article class="card" data-deliverable="${HubView.esc(item.id)}">
        <h3>${HubView.esc(item.id)} · ${HubView.esc(item.assay)}</h3>
        <p class="meta">${HubView.esc(item.lab)}</p>
        <p class="meta">${HubView.esc(item.status)} · due ${HubView.esc(item.due)}</p>
        ${HubDemoView.button(item, HubView.esc)}
      </article>`).join("");
  }
}

HubView.render();
