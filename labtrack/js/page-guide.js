import { LabPage } from "./page.js";

/**
 * The guide's two read methods and the store's operations, installed on LabPage.prototype.
 * Each store operation runs through settle(), so the view redraws and the listeners hear it.
 */
Object.assign(LabPage.prototype, {
  /**
   * Find candidate procedures for a request. Read-only and deterministic.
   *
   * :param request: The visitor's request in plain words.
   * :return: {ok, candidates, refused, ...} or a refusal when no guide is attached.
   */
  findProcedure(request) {
    if (!this.guide) {
      return { ok: false, reason: "The guide is not ready yet." };
    }
    if (typeof request !== "string" || request.trim().length < 2 || request.length > 400) {
      return { ok: false, reason: "Give the request in 2 to 400 characters.", field: "request" };
    }
    const found = this.guide.find(request);
    if (found.unsupported || found.candidates.length === 0) {
      const refusal = this.guide.refuseRequest(request, "unknown-procedure");
      return { ok: true, candidates: [], refused: true, code: refusal.code, reason: refusal.detail, canDo: refusal.list };
    }
    return { ok: true, candidates: found.candidates, refused: false };
  },

  /**
   * Show one step of a published procedure. The gate checks it against the live page first.
   * This only points at a control; it never clicks one.
   *
   * :param args: {procedureId, step, key}.
   * :return: {ok: true, say, step, total} or {ok: false, code, reason}.
   */
  showStep(args) {
    if (!this.guide) {
      return { ok: false, reason: "The guide is not ready yet." };
    }
    const answer = this.guide.showStep(args?.procedureId, args?.step, args?.key);
    if (!answer.ok) {
      return { ok: false, code: answer.code, reason: answer.detail };
    }
    return { ok: true, say: answer.say, step: answer.number, total: answer.total, title: answer.title, effect: answer.step.effect };
  },
});

for (const name of ["createProject", "createProtocol", "createRun", "setRunState", "setArchived", "addSample", "addComment"]) {
  LabPage.prototype[name] = function run(args, via = "person") {
    return this.settle(this.store[name](args, via));
  };
}
