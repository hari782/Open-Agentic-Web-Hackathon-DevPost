import { NotebookStore } from "./store.js";

/**
 * Witness workflow operations. Installed on NotebookStore.prototype.
 *
 * The persona is read from the store (page state). None of these methods takes a persona
 * argument, so a manipulated model cannot pass "witness" to get past the check.
 */
const WitnessOps = {
  /**
   * Send an experiment to the witness. The scientist does this.
   *
   * :param args: {experimentId}.
   * :param via: "person" or "agent".
   * :return: {ok: true, version} or a refusal.
   */
  requestWitness(args, via = "person") {
    const bad = NotebookStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const experiment = this.experiment(args?.experimentId);
    if (!experiment) {
      return NotebookStore.refuse("That experiment does not exist.", "experimentId");
    }
    if (this.persona !== "scientist") {
      return NotebookStore.refuse("Only the scientist can send an experiment to the witness.");
    }
    if (experiment.status !== "draft") {
      return NotebookStore.refuse(`${experiment.id} is already ${NotebookStore.statusWords(experiment.status)}.`, "experimentId");
    }
    if (experiment.entries.length === 0) {
      return NotebookStore.refuse(`${experiment.id} has no entries yet. Log an entry first.`, "experimentId");
    }
    experiment.status = "awaiting_witness";
    experiment.witnessRequestedBy = this.persona;
    experiment.version += 1;
    this.record(via, "witness.request", `${experiment.id} sent to the witness`);
    return { ok: true, version: experiment.version };
  },

  /**
   * Check a witness sign-off without changing anything. The confirmation dialog calls
   * this first, so it never offers a button that cannot work.
   *
   * :param args: {experimentId, expectedVersion}.
   * :return: {ok: true, experiment} with the facts the dialog shows, or a refusal.
   */
  checkSignOff(args) {
    const experiment = this.experiment(args?.experimentId);
    if (!experiment) {
      return NotebookStore.refuse("That experiment does not exist.", "experimentId");
    }
    if (!Number.isInteger(args?.expectedVersion)) {
      return NotebookStore.refuse("expectedVersion must be the experiment's current version.", "expectedVersion");
    }
    if (this.persona !== "witness") {
      return NotebookStore.refuse("Only the witness can sign off. Switch to the Witness role on the page first.");
    }
    if (experiment.status !== "awaiting_witness") {
      return NotebookStore.refuse(`${experiment.id} is ${NotebookStore.statusWords(experiment.status)}, so there is nothing to sign.`, "experimentId");
    }
    if (experiment.version !== args.expectedVersion) {
      return NotebookStore.refuse(`${experiment.id} changed since you looked at it (now version ${experiment.version}). Read it again before signing.`, "expectedVersion");
    }
    return {
      ok: true,
      experiment: {
        id: experiment.id,
        title: experiment.title,
        version: experiment.version,
        entryCount: experiment.entries.length,
        requestedBy: experiment.witnessRequestedBy,
        signer: this.persona,
      },
    };
  },

  /**
   * Sign an experiment as the witness. This cannot be undone.
   *
   * :param args: {experimentId, expectedVersion}.
   * :param via: "person" or "agent".
   * :return: {ok: true, receipt} or a refusal. Nothing changes on a refusal.
   */
  witnessSignOff(args, via = "person") {
    const bad = NotebookStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const check = this.checkSignOff(args);
    if (!check.ok) {
      return check;
    }
    const experiment = this.experiment(args.experimentId);
    experiment.status = "signed";
    experiment.signedBy = this.persona;
    experiment.signedAt = this.clock();
    experiment.version += 1;
    this.record(via, "witness.signoff", `${experiment.id} signed by the witness`);
    return {
      ok: true,
      receipt: {
        experimentId: experiment.id,
        status: experiment.status,
        signedBy: experiment.signedBy,
        signedAt: experiment.signedAt,
        version: experiment.version,
      },
    };
  },
};

Object.assign(NotebookStore.prototype, WitnessOps);
