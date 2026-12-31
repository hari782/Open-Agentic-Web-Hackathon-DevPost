import { Seed } from "./seed.js";

/**
 * The Benchwise lab notebook's data and rules, with no DOM.
 *
 * The page's buttons and the agent's actions both call these methods, so the person and
 * the assistant follow one set of rules (site_actions.md: "call the same functions as the
 * page's own buttons"). Every operation checks its whole input first, changes nothing when
 * it refuses, and returns {ok: false, reason, field}. It throws only on a bug.
 *
 * Two safety properties live here and nowhere else:
 *   - The persona (scientist or witness) is page state. No operation accepts a persona
 *     argument, so a manipulated model cannot claim to be the witness.
 *   - A witness sign-off needs the experiment's current version, so a visitor never
 *     confirms one record and signs another.
 */
export class NotebookStore {
  static PERSONAS = ["scientist", "witness"];
  static VIA = ["person", "agent"];

  /**
   * Create a store with the demo data.
   *
   * :param clock: A function that returns the current time as an ISO string.
   */
  constructor(clock = () => new Date().toISOString()) {
    this.clock = clock;
    this.reset();
  }

  /**
   * Put the demo data back, as on first load. The persona goes back to the scientist.
   *
   * :return: {ok: true}.
   */
  reset() {
    this.persona = Seed.START_PERSONA;
    this.rev = 1;
    this.notebooks = Seed.notebooks();
    this.experiments = Seed.experiments();
    this.plates = Seed.plates();
    this.auditLog = Seed.audit();
    this.nextAuditId = this.auditLog.length + 1;
    this.nextNotebook = this.notebooks.length + 1;
    this.nextExperiment = 414;
    return { ok: true };
  }

  /**
   * A private copy of everything the visitor could have changed, so the scripted tour can
   * run on fresh demo data and then put the visitor's own notebook back exactly.
   *
   * :return: An opaque snapshot for restore().
   */
  snapshot() {
    return structuredClone({
      persona: this.persona,
      rev: this.rev,
      notebooks: this.notebooks,
      experiments: this.experiments,
      plates: this.plates,
      auditLog: this.auditLog,
      nextAuditId: this.nextAuditId,
      nextNotebook: this.nextNotebook,
      nextExperiment: this.nextExperiment,
    });
  }

  /**
   * Put back what snapshot() took.
   *
   * :param snapshot: A value from snapshot().
   * :return: {ok: true}.
   */
  restore(snapshot) {
    Object.assign(this, structuredClone(snapshot));
    return { ok: true };
  }

  /**
   * Refuse with a reason. Nothing changes.
   *
   * :param reason: A sentence for the visitor.
   * :param field: The argument that caused it, if one did.
   * :return: The refusal.
   */
  static refuse(reason, field = null) {
    return field ? { ok: false, reason: reason, field: field } : { ok: false, reason: reason };
  }

  /**
   * Check the "who did it" marker.
   *
   * :param via: "person" or "agent".
   * :return: A refusal, or null when it is fine.
   */
  static checkVia(via) {
    return NotebookStore.VIA.includes(via) ? null : NotebookStore.refuse("Unknown actor.", "via");
  }

  /**
   * Write one line in the audit trail and bump the page revision.
   *
   * :param via: "person" or "agent".
   * :param action: A short code such as entry.save.
   * :param detail: A sentence about what changed.
   */
  record(via, action, detail) {
    this.auditLog.push({
      id: this.nextAuditId,
      at: this.clock(),
      actor: this.persona,
      via: via,
      action: action,
      detail: detail,
    });
    this.nextAuditId += 1;
    this.rev += 1;
  }

  /**
   * Find an experiment by id.
   *
   * :param id: The experiment id, such as EXP-0412.
   * :return: The experiment, or undefined.
   */
  experiment(id) {
    return this.experiments.find((candidate) => candidate.id === id);
  }

  /**
   * Switch the persona. Only the page's own switch calls this. No agent action does.
   *
   * :param persona: "scientist" or "witness".
   * :return: {ok: true, persona} or a refusal.
   */
  setPersona(persona) {
    if (!NotebookStore.PERSONAS.includes(persona)) {
      return NotebookStore.refuse("Pick scientist or witness.", "persona");
    }
    if (persona !== this.persona) {
      this.persona = persona;
      this.rev += 1;
    }
    return { ok: true, persona: this.persona };
  }

  /**
   * Words for a status, for messages.
   *
   * :param status: draft, awaiting_witness or signed.
   * :return: A phrase.
   */
  static statusWords(status) {
    return { draft: "a draft", awaiting_witness: "waiting for the witness", signed: "signed" }[status] || status;
  }

  /**
   * Copy an experiment so callers cannot change the store's data.
   *
   * :param experiment: An experiment.
   * :return: A deep copy.
   */
  static copyExperiment(experiment) {
    return {
      ...experiment,
      entries: experiment.entries.map((entry) => ({ ...entry, metadata: entry.metadata ? { ...entry.metadata } : null })),
    };
  }

  /**
   * The state the page shows and the model reads. Copies only.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      demoNotice: Seed.DEMO_LABEL,
      persona: this.persona,
      revision: this.rev,
      notebooks: this.notebooks.map((notebook) => ({ ...notebook })),
      experiments: this.experiments.map(NotebookStore.copyExperiment),
      plates: this.plates.map((plate) => ({
        id: plate.id,
        barcode: plate.barcode,
        assay: plate.assay,
        sampleIds: plate.wellGroups.flatMap((group) => group.samples.map((sample) => sample.id)),
      })),
      recentAudit: this.auditLog.slice(-8).map((line) => ({ ...line })),
    };
  }

  /**
   * The whole audit trail.
   *
   * :return: A copy, oldest first.
   */
  audit() {
    return this.auditLog.map((line) => ({ ...line }));
  }
}
