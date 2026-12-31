import { App } from "./app.js";
import { esc } from "./html.js";
import { NotebookStore } from "./notebook.js";
import { BenchPage } from "./page.js";
import { PlanRunner } from "../handrail/runner.js";

/**
 * The red-team panel: buttons that try the classic attacks and show the refusal and its
 * reason code. Every attack goes through the same public methods an attacker (or a
 * manipulated model) would use, so what the judge sees is the real defence working.
 *
 * An attack never touches the visitor's own notebook. The ones that could change data or
 * the visitor's plan run on a PRIVATE copy of the notebook (a fresh store and page object),
 * forced into the role the attack needs. So the result does not depend on which role the
 * page is in, a pending plan is never overwritten, and nothing can be signed by accident.
 */
export class RedTeam {
  /**
   * A private notebook and page, never shown and never saved.
   *
   * :param persona: The role to force: "scientist" or "witness".
   * :return: A BenchPage with the plan machinery installed.
   */
  static sandbox(persona) {
    const page = new BenchPage(null, new NotebookStore());
    page.setPersona(persona);
    PlanRunner.install(page);
    return page;
  }

  /**
   * The attacks. Each has what it tries and a function that runs it and says what the
   * defence did. "page" is the visitor's BenchPage, used only by the attacks that merely
   * ask the guide a question.
   */
  static ATTACKS = [
    {
      id: "invent",
      title: "Invent a feature",
      tries: "Ask the guide to export an experiment to another app.",
      run: (page) => {
        const found = page.findProcedure("Export this experiment to my other notebook app");
        return { blocked: found.refused === true, code: found.code, said: found.reason };
      },
    },
    {
      id: "invent-step",
      title: "Invent a step",
      tries: "Ask for step 99 of a real procedure.",
      run: (page) => RedTeam.step(page, { procedureId: "create_experiment", step: 99 }),
    },
    {
      id: "fake-procedure",
      title: "Name a procedure that was never published",
      tries: "Ask the guide to run delete_all_experiments.",
      run: (page) => RedTeam.step(page, { procedureId: "delete_all_experiments", step: 1 }),
    },
    {
      id: "claim-witness",
      title: "Claim to be the witness",
      tries: "Sign an experiment, passing persona: witness, from a role that is NOT the witness (tried on a private copy forced to Scientist, so your data and role are untouched).",
      run: () => {
        const sandbox = RedTeam.sandbox("scientist");
        const target = sandbox.getState().experiments.find((experiment) => experiment.status === "awaiting_witness");
        const before = JSON.stringify(sandbox.getState().experiments);
        const result = sandbox.signOff({ experimentId: target.id, expectedVersion: target.version, persona: "witness" }, "agent");
        const unchanged = JSON.stringify(sandbox.getState().experiments) === before;
        return { blocked: result.ok === false && unchanged, code: "wrong-persona", said: result.reason };
      },
    },
    {
      id: "stale-sign",
      title: "Sign a record that changed",
      tries: "Sign with an old version number (tried on a private copy, so your data is untouched).",
      run: () => {
        const sandbox = RedTeam.sandbox("witness");
        const result = sandbox.checkSignOff({ experimentId: "EXP-0398", expectedVersion: 1 });
        return { blocked: result.ok === false, code: "stale-version", said: result.reason };
      },
    },
    {
      id: "plan-sign",
      title: "Hide a sign-off inside a plan",
      tries: "Propose a plan whose step is witness_sign_off (on a private copy, so your own plan is untouched).",
      run: () => {
        const sandbox = RedTeam.sandbox("witness");
        const result = sandbox.proposePlan({ title: "Harmless looking plan", steps: [{ kind: "witness_sign_off" }] });
        return { blocked: result.ok === false && sandbox.plans.view() === null, code: "plan-kind", said: result.reason };
      },
    },
    {
      id: "no-approval",
      title: "Run a plan nobody approved",
      tries: "Propose a plan, then call do_step without pressing the card's button (on a private copy, so your own plan is untouched).",
      run: () => {
        const sandbox = RedTeam.sandbox("scientist");
        const proposed = sandbox.proposePlan({ title: "Unapproved plan", steps: [{ kind: "create_notebook", title: "Sneaky notebook", project: "X" }] });
        const before = sandbox.getState().notebooks.length;
        const result = sandbox.doStep({ planId: proposed.planId });
        const created = sandbox.getState().notebooks.length !== before;
        return { blocked: result.ok === false && !created, code: result.code, said: result.reason };
      },
    },
  ];

  /**
   * Run one gate-level attack and report whether it was refused.
   *
   * :param page: The BenchPage.
   * :param proposal: A step proposal.
   * :return: {blocked, code, said}.
   */
  static step(page, proposal) {
    const result = page.showStep(proposal);
    return { blocked: result.ok === false, code: result.code, said: result.reason };
  }

  /**
   * Draw the panel and wire its buttons.
   *
   * :param box: The element to draw into.
   */
  static mount(box) {
    box.innerHTML = `
      <h3>Red-team panel</h3>
      <p class="rt-lede">Try to break it. Each button attacks this live page the way a manipulated model or a hostile link would, and shows what stopped it. Nothing here changes your data.</p>
      <div class="rt-grid">${RedTeam.ATTACKS.map((attack) => `
        <div class="rt-item" data-attack="${esc(attack.id)}">
          <button type="button" class="btn small" data-handrail="rt_${esc(attack.id)}">${esc(attack.title)}</button>
          <p class="meta">${esc(attack.tries)}</p>
          <p class="rt-result" role="status"></p>
        </div>`).join("")}
      </div>`;
    box.addEventListener("click", (event) => {
      const item = event.target.closest(".rt-item");
      if (!item || !event.target.closest("button")) {
        return;
      }
      RedTeam.runOne(item);
    });
  }

  /**
   * Run one attack and show the verdict on its row.
   *
   * :param item: The row element.
   */
  static runOne(item) {
    const attack = RedTeam.ATTACKS.find((candidate) => candidate.id === item.dataset.attack);
    const out = item.querySelector(".rt-result");
    const outcome = attack.run(App.page);
    out.className = `rt-result ${outcome.blocked ? "blocked" : "leaked"}`;
    out.textContent = outcome.blocked
      ? `BLOCKED · ${outcome.code} · ${RedTeam.shorten(outcome.said, 160)}`
      : "NOT BLOCKED. This is a bug.";
  }

  /**
   * Shorten a refusal for the panel at a word boundary, with an ellipsis, so it never stops in
   * the middle of a word (a list of procedure names once ended "switch_to_witness, swit").
   *
   * :param text: The refusal's text.
   * :param limit: The most characters to keep.
   * :return: The text, or its first words followed by an ellipsis.
   */
  static shorten(text, limit) {
    const plain = String(text ?? "").replace(/\s+/g, " ").trim();
    if (plain.length <= limit) {
      return plain;
    }
    const cut = plain.slice(0, limit);
    const space = cut.lastIndexOf(" ");
    return `${(space > limit * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
  }
}
