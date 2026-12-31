import { LabStore } from "./store.js";

/**
 * Structure operations: projects, protocols and runs. Installed on LabStore.prototype.
 */
Object.assign(LabStore.prototype, {
  /**
   * Create a project.
   *
   * :param args: {name, owner}.
   * :param via: "person" or "agent".
   * :return: {ok: true, project} or a refusal.
   */
  createProject(args, via = "person") {
    const bad = LabStore.text(args?.name, "name", "a project name") || LabStore.text(args?.owner, "owner", "an owner", 2, 60) || LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const name = String(args.name).trim();
    if (this.projects.some((one) => one.name.toLowerCase() === name.toLowerCase())) {
      return LabStore.refuse(`A project called "${name}" already exists.`, "name");
    }
    const project = { id: `P-${this.next.project}`, name, owner: String(args.owner).trim(), archived: false };
    this.next.project += 1;
    this.projects.push(project);
    this.record(via, "project.create", `Project ${project.id} "${name}"`);
    return { ok: true, project: { ...project } };
  },

  /**
   * Create a protocol inside a project.
   *
   * :param args: {projectId, title, steps: [string] or text with one step per line}.
   * :param via: "person" or "agent".
   * :return: {ok: true, protocol} or a refusal.
   */
  createProtocol(args, via = "person") {
    const project = this.projects.find((one) => one.id === args?.projectId);
    if (!project) {
      return LabStore.refuse("That project does not exist.", "projectId");
    }
    const steps = (Array.isArray(args.steps) ? args.steps : String(args.steps ?? "").split("\n")).map((step) => String(step).trim()).filter(Boolean);
    const bad = LabStore.text(args.title, "title", "a protocol title") || (steps.length === 0 ? LabStore.refuse("Give at least one step.", "steps") : null) || LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const protocol = { id: `PR-${this.next.protocol}`, projectId: project.id, title: String(args.title).trim(), steps: steps.slice(0, 20).map((step) => step.slice(0, 120)) };
    this.next.protocol += 1;
    this.protocols.push(protocol);
    this.record(via, "protocol.create", `Protocol ${protocol.id} "${protocol.title}" in ${project.id}`);
    return { ok: true, protocol: { ...protocol, steps: [...protocol.steps] } };
  },

  /**
   * Plan a run of a protocol.
   *
   * :param args: {protocolId, title}.
   * :param via: "person" or "agent".
   * :return: {ok: true, run} or a refusal.
   */
  createRun(args, via = "person") {
    const protocol = this.protocols.find((one) => one.id === args?.protocolId);
    if (!protocol) {
      return LabStore.refuse("That protocol does not exist.", "protocolId");
    }
    const bad = LabStore.text(args.title, "title", "a run title") || LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const run = { id: `R-${this.next.run}`, projectId: protocol.projectId, protocolId: protocol.id, title: String(args.title).trim(), state: "planned", result: "" };
    this.next.run += 1;
    this.runs.push(run);
    this.record(via, "run.create", `Run ${run.id} "${run.title}" of ${protocol.id}`);
    return { ok: true, run: { ...run } };
  },

  /**
   * Move a run along: planned, then running, then done. A result is needed to finish it.
   *
   * :param args: {runId, state, result}.
   * :param via: "person" or "agent".
   * :return: {ok: true, run} or a refusal.
   */
  setRunState(args, via = "person") {
    const run = this.runs.find((one) => one.id === args?.runId);
    if (!run) {
      return LabStore.refuse("That run does not exist.", "runId");
    }
    const order = LabStore.RUN_STATES;
    if (!order.includes(args.state) || order.indexOf(args.state) !== order.indexOf(run.state) + 1) {
      return LabStore.refuse(`${run.id} is ${run.state}, so the next state is ${order[order.indexOf(run.state) + 1] || "none: it is finished"}.`, "state");
    }
    if (args.state === "done" && String(args.result ?? "").trim().length < 2) {
      return LabStore.refuse("Type the result before finishing a run.", "result");
    }
    const bad = LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    run.state = args.state;
    if (args.state === "done") {
      run.result = String(args.result).trim().slice(0, 120);
    }
    this.record(via, "run.state", `${run.id} is now ${run.state}`);
    return { ok: true, run: { ...run } };
  },

  /**
   * Archive or restore a project. It stays listed and nothing in it is deleted, and it can be
   * undone, so this is a plain write and not irreversible.
   *
   * :param args: {projectId, archived}.
   * :param via: "person" or "agent".
   * :return: {ok: true, project} or a refusal.
   */
  setArchived(args, via = "person") {
    const project = this.projects.find((one) => one.id === args?.projectId);
    if (!project) {
      return LabStore.refuse("That project does not exist.", "projectId");
    }
    const bad = LabStore.checkVia(via);
    if (bad) {
      return bad;
    }
    project.archived = args.archived === true;
    this.record(via, "project.archive", `${project.id} ${project.archived ? "archived" : "restored"}`);
    return { ok: true, project: { ...project } };
  },
});
