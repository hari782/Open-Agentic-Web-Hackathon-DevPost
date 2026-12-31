import { NotebookStore } from "./store.js";

/**
 * Structure operations: notebooks and experiments. Installed on NotebookStore.prototype.
 * Each method checks all input first and refuses with {ok: false, reason, field}.
 */
const StructureOps = {
  /**
   * Create a notebook.
   *
   * :param args: {title, project}.
   * :param via: "person" or "agent".
   * :return: {ok: true, notebook} or a refusal.
   */
  createNotebook(args, via = "person") {
    const bad = NotebookStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const title = typeof args?.title === "string" ? args.title.trim() : "";
    const project = typeof args?.project === "string" ? args.project.trim() : "";
    if (title.length < 3 || title.length > 60) {
      return NotebookStore.refuse("Give the notebook a title of 3 to 60 characters.", "title");
    }
    if (project.length < 1 || project.length > 40) {
      return NotebookStore.refuse("Give the notebook a project name of up to 40 characters.", "project");
    }
    if (this.notebooks.some((notebook) => notebook.title.toLowerCase() === title.toLowerCase())) {
      return NotebookStore.refuse("A notebook with that title already exists.", "title");
    }
    const notebook = { id: `nb-${this.nextNotebook}`, title: title, project: project };
    this.nextNotebook += 1;
    this.notebooks.push(notebook);
    this.record(via, "notebook.create", `Notebook "${title}" created`);
    return { ok: true, notebook: { ...notebook } };
  },

  /**
   * Create an experiment in a notebook.
   *
   * :param args: {notebookId, title}.
   * :param via: "person" or "agent".
   * :return: {ok: true, experiment} or a refusal.
   */
  createExperiment(args, via = "person") {
    const bad = NotebookStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const notebook = this.notebooks.find((candidate) => candidate.id === args?.notebookId);
    if (!notebook) {
      return NotebookStore.refuse("That notebook does not exist.", "notebookId");
    }
    const title = typeof args?.title === "string" ? args.title.trim() : "";
    if (title.length < 3 || title.length > 80) {
      return NotebookStore.refuse("Give the experiment a title of 3 to 80 characters.", "title");
    }
    const id = `EXP-${String(this.nextExperiment).padStart(4, "0")}`;
    this.nextExperiment += 1;
    const experiment = {
      id: id,
      notebookId: notebook.id,
      title: title,
      status: "draft",
      version: 1,
      witnessRequestedBy: null,
      signedBy: null,
      signedAt: null,
      entries: [],
    };
    this.experiments.push(experiment);
    this.record(via, "experiment.create", `${id} "${title}" created in ${notebook.title}`);
    return { ok: true, experiment: NotebookStore.copyExperiment(experiment) };
  },
};

Object.assign(NotebookStore.prototype, StructureOps);
