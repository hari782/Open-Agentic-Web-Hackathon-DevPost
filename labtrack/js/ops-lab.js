import { LabStore } from "./store.js";

/**
 * Inventory and comment operations. Installed on LabStore.prototype.
 */
Object.assign(LabStore.prototype, {
  /**
   * Add a sample to the freezer inventory.
   *
   * :param args: {name, freezer, shelf, quantityUl}.
   * :param via: "person" or "agent".
   * :return: {ok: true, sample} or a refusal.
   */
  addSample(args, via = "person") {
    const quantity = Number(args?.quantityUl);
    const bad = LabStore.text(args?.name, "name", "a sample name") || LabStore.text(args?.freezer, "freezer", "a freezer", 2, 40) || LabStore.text(args?.shelf, "shelf", "a shelf", 1, 12)
      || (Number.isFinite(quantity) && quantity > 0 && quantity <= 100000 ? null : LabStore.refuse("Quantity must be a number above 0 and at most 100000.", "quantityUl"))
      || LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const sample = { id: `FZ-${String(this.next.sample).padStart(3, "0")}`, name: String(args.name).trim(), freezer: String(args.freezer).trim(), shelf: String(args.shelf).trim(), quantityUl: quantity };
    this.next.sample += 1;
    this.samples.push(sample);
    this.record(via, "sample.add", `Sample ${sample.id} "${sample.name}" in ${sample.freezer} ${sample.shelf}`);
    return { ok: true, sample: { ...sample } };
  },

  /**
   * Comment on a run.
   *
   * :param args: {runId, by, text}.
   * :param via: "person" or "agent".
   * :return: {ok: true, comment} or a refusal.
   */
  addComment(args, via = "person") {
    if (!this.runs.some((one) => one.id === args?.runId)) {
      return LabStore.refuse("That run does not exist.", "runId");
    }
    const bad = LabStore.text(args.text, "text", "a comment", 2, 280) || LabStore.text(args.by, "by", "your name", 2, 40) || LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const comment = { id: `C-${this.next.comment}`, runId: args.runId, by: String(args.by).trim(), text: String(args.text).trim(), via, at: this.clock() };
    this.next.comment += 1;
    this.comments.push(comment);
    this.record(via, "comment.add", `Comment ${comment.id} on ${comment.runId}`);
    return { ok: true, comment: { ...comment } };
  },
});
