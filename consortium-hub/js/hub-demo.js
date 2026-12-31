import { ProcedureLinks } from "../handrail/links.js";
import { LinkGuard } from "./link-guard.js";
import { HubData } from "./hub-data.js";
import { HubDemoView } from "./hub-demo-view.js";

/**
 * The keyless demo on each deliverable card: "Ask Benchwise how to provide this".
 *
 * It is NOT an AI model, and the button says so. A fixed question (written by the Hub, in
 * HubData) goes to the one partner the manifest allows, through Benchwise's real action
 * bridge, and only after the visitor agrees on a consent card that shows exactly what will
 * be sent. Then the Hub builds the Procedure Link ITSELF, in code, from the partner origin
 * in allowed_peers and the procedure id Benchwise named. The link text Benchwise sends back
 * is never used, and the result still goes through LinkGuard before it can be clicked.
 *
 * Declining sends nothing. If Benchwise does not answer, the card says so and invents
 * nothing.
 */
export class HubDemo {
  /**
   * :param options: {doc, partner, ask}.
   *   partner: the origin from allowed_peers, or null when there is none.
   *   ask: async (partner, request, experimentId) => Benchwise's answer. Tests pass a stub.
   */
  constructor(options) {
    this.doc = options.doc;
    this.partner = options.partner;
    this.ask = options.ask;
    this.guard = this.partner ? new LinkGuard(this.partner, this.doc, { [this.partner]: "Benchwise" }) : null;
  }

  /**
   * Listen for the buttons on the deliverable list.
   *
   * :param root: The element holding the cards.
   */
  watch(root) {
    root.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-demo]");
      const holder = button ? button.closest(".demo-ask") : null;
      if (!holder) {
        return;
      }
      const id = holder.dataset.demoFor;
      if (button.dataset.demo === "ask") {
        this.consent(holder, id);
      } else if (button.dataset.demo === "allow") {
        this.send(holder, id);
      } else {
        this.say(holder, "Declined. Nothing was sent to Benchwise.");
      }
    });
  }

  /**
   * Show what would be sent and where, and wait for the visitor to decide.
   *
   * :param holder: The card's demo area.
   * :param id: The deliverable id.
   */
  consent(holder, id) {
    if (!this.partner) {
      this.say(holder, "No partner is allowed in this site's manifest, so there is nobody to ask.");
      return;
    }
    const card = HubDemoView.consent(this.doc, this.partner, HubData.ASKS[id].request);
    holder.querySelector(".demo-out").replaceChildren(card);
    card.querySelector("button").focus();
  }

  /**
   * Send the fixed question after the visitor allowed it, and show the result.
   *
   * :param holder: The card's demo area.
   * :param id: The deliverable id.
   */
  async send(holder, id) {
    const spec = HubData.ASKS[id];
    this.say(holder, "Asking Benchwise…");
    try {
      this.show(holder, await this.ask(this.partner, spec.request, spec.experimentId), spec);
    } catch (error) {
      this.say(holder, `Benchwise did not answer (${String(error?.message || error).slice(0, 120)}). Nothing was changed, and nothing was invented.`);
    }
  }

  /**
   * Show Benchwise's answer, with a link built here, in code.
   *
   * :param holder: The card's demo area.
   * :param answer: What Benchwise's find_procedure returned.
   * :param spec: {experimentId, request}.
   */
  show(holder, answer, spec) {
    if (!answer || answer.found !== true) {
      this.say(holder, `Benchwise has no procedure for that. ${String(answer?.reason || "").slice(0, 160)}`);
      return;
    }
    const link = ProcedureLinks.build(`${this.partner}/index.html`, String(answer.procedureId), spec.experimentId);
    if (!link) {
      this.say(holder, "Benchwise named a procedure with an invalid id, so no link was made.");
      return;
    }
    const out = holder.querySelector(".demo-out");
    out.replaceChildren(...HubDemoView.result(this.doc, answer, link));
    this.guard.scan(out);
  }

  /**
   * Show one plain sentence in a card's demo area.
   *
   * :param holder: The card's demo area.
   * :param text: The sentence.
   */
  say(holder, text) {
    holder.querySelector(".demo-out").replaceChildren(HubDemoView.el(this.doc, "p", text));
  }
}
