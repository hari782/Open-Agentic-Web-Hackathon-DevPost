/**
 * LabTrack's data and shared rules, with no DOM. A deliberately different app from Benchwise:
 * work is organised into PROJECTS that hold PROTOCOLS and RUNS, samples live in a freezer
 * inventory, and a person can comment on a run. The operations are in ops-*.js and are installed
 * on LabStore.prototype, so a person's buttons and an assistant follow one set of rules.
 *
 * Each operation checks its whole input first, changes nothing when it refuses, and returns
 * {ok: false, reason, field}. It throws only on a bug.
 */
export class LabStore {
  static DEMO_LABEL = "Demo data: synthetic, made up for this demo. No real samples, people or results.";
  static VIA = ["person", "agent"];
  static RUN_STATES = ["planned", "running", "done"];

  /**
   * :param clock: A function that returns the current time as an ISO string.
   */
  constructor(clock = () => new Date().toISOString()) {
    this.clock = clock;
    this.reset();
  }

  /**
   * Put the demo data back, as on first load.
   *
   * :return: {ok: true}.
   */
  reset() {
    this.rev = 1;
    this.projects = [
      { id: "P-1", name: "Protein stability", owner: "Dr. Imani Okafor", archived: false },
      { id: "P-2", name: "Cell viability panel", owner: "Dr. Tomas Reyes", archived: false },
    ];
    this.protocols = [
      { id: "PR-1", projectId: "P-1", title: "Thermal shift assay", steps: ["Thaw protein on ice", "Mix with dye at 5x", "Run 25 to 95 C at 1 C/min"] },
      { id: "PR-2", projectId: "P-2", title: "MTT viability read", steps: ["Seed 5,000 cells per well", "Dose for 48 h", "Add MTT and read at 570 nm"] },
    ];
    this.runs = [
      { id: "R-101", projectId: "P-1", protocolId: "PR-1", title: "Lysozyme melt, buffer A", state: "done", result: "Tm 71.4 C" },
      { id: "R-102", projectId: "P-1", protocolId: "PR-1", title: "Lysozyme melt, buffer B", state: "running", result: "" },
      { id: "R-201", projectId: "P-2", protocolId: "PR-2", title: "HeLa dose response", state: "planned", result: "" },
    ];
    this.samples = [
      { id: "FZ-001", name: "Lysozyme stock", freezer: "Freezer 1", shelf: "A2", quantityUl: 500 },
      { id: "FZ-002", name: "SYPRO dye 5000x", freezer: "Freezer 1", shelf: "B1", quantityUl: 80 },
      { id: "FZ-003", name: "HeLa vial", freezer: "Nitrogen tank", shelf: "T4", quantityUl: 1000 },
    ];
    this.comments = [
      { id: "C-1", runId: "R-101", by: "Dr. Imani Okafor", text: "Buffer A looks stable; repeat once.", via: "person", at: "2027-01-02T09:00:00.000Z" },
    ];
    this.auditLog = [];
    this.next = { project: 3, protocol: 3, run: 202, sample: 4, comment: 2 };
    return { ok: true };
  }

  /**
   * A private copy of everything the visitor could have changed.
   *
   * :return: An opaque snapshot for restore().
   */
  snapshot() {
    return structuredClone({ rev: this.rev, projects: this.projects, protocols: this.protocols, runs: this.runs, samples: this.samples, comments: this.comments, auditLog: this.auditLog, next: this.next });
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
    return field ? { ok: false, reason, field } : { ok: false, reason };
  }

  /**
   * Check a short text field.
   *
   * :param value: What was given.
   * :param field: The field's name.
   * :param label: How to call it in a sentence.
   * :param min: The shortest allowed.
   * :param max: The longest allowed.
   * :return: A refusal, or null when it is fine.
   */
  static text(value, field, label, min = 3, max = 80) {
    const clean = String(value ?? "").trim();
    if (clean.length < min) {
      return LabStore.refuse(`Give ${label} of at least ${min} characters.`, field);
    }
    return clean.length > max ? LabStore.refuse(`${label[0].toUpperCase()}${label.slice(1)} can be at most ${max} characters.`, field) : null;
  }

  /**
   * Check the "who did it" marker.
   *
   * :param via: "person" or "agent".
   * :return: A refusal, or null when it is fine.
   */
  static checkVia(via) {
    return LabStore.VIA.includes(via) ? null : LabStore.refuse("Unknown actor.", "via");
  }

  /**
   * Write one line in the audit trail and bump the revision.
   *
   * :param via: "person" or "agent".
   * :param action: A short code such as run.create.
   * :param detail: A sentence about what changed.
   */
  record(via, action, detail) {
    this.auditLog.push({ id: this.auditLog.length + 1, at: this.clock(), via, action, detail });
    this.rev += 1;
  }

  /**
   * The state the page shows and a model reads. Copies only.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      demoNotice: LabStore.DEMO_LABEL,
      revision: this.rev,
      projects: this.projects.map((one) => ({ ...one })),
      protocols: this.protocols.map((one) => ({ ...one, steps: [...one.steps] })),
      runs: this.runs.map((one) => ({ ...one })),
      samples: this.samples.map((one) => ({ ...one })),
      comments: this.comments.map((one) => ({ ...one })),
    };
  }

  /**
   * The whole audit trail, oldest first.
   *
   * :return: A copy.
   */
  audit() {
    return this.auditLog.map((one) => ({ ...one }));
  }
}
