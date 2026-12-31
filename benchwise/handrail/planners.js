/**
 * The "Do it for me" planners. Each one turns a short form into a plan for the page's own
 * preview card, using only the plan kinds the runner allows. A planner asks only for what
 * the page cannot work out by itself, and it can never sign: signing is not a plan kind.
 *
 * A planner is built in code from the page's real data. A model never supplies one.
 */
export class Planners {
  /**
   * Build the planners for a page.
   *
   * :param page: The BenchPage.
   * :return: {procedureId: {form(values, key), plan(values, key)}}.
   */
  static create(page) {
    return {
      create_experiment: Planners.createExperiment(page),
      log_assay_entry: Planners.logAssay(page),
      request_witness_signoff: Planners.sendToWitness(page),
    };
  }

  /**
   * Read a number from a form value.
   *
   * :param text: The typed text.
   * :return: The number, or NaN when it is empty or not a number.
   */
  static number(text) {
    return String(text ?? "").trim() === "" ? Number.NaN : Number(text);
  }

  /**
   * "Create an experiment": a notebook and a title.
   *
   * :param page: The BenchPage.
   * :return: The planner.
   */
  static createExperiment(page) {
    return {
      form: (values) => ({
        intro: "Pick the notebook and give the experiment a title. You will see the plan before anything happens.",
        fields: [
          { name: "notebook", label: "Notebook", type: "select", options: page.getState().notebooks.map((notebook) => [notebook.title, notebook.title]), value: values.notebook },
          { name: "title", label: "Experiment title", type: "text", value: values.title },
        ],
      }),
      plan: (values) => {
        const title = String(values.title ?? "").trim();
        if (title.length < 3) {
          return { ok: false, reason: "Give the experiment a title of at least 3 characters." };
        }
        return { ok: true, args: { title: `Create the experiment "${title}"`.slice(0, 80), steps: [{ kind: "create_experiment", notebook: values.notebook, title }] } };
      },
    };
  }

  /**
   * "Log an assay result": which experiment, the plate, the readout, and the sample.
   *
   * :param page: The BenchPage.
   * :return: The planner.
   */
  static logAssay(page) {
    const drafts = () => page.getState().experiments.filter((experiment) => experiment.status === "draft");
    const samples = (plate) => page.plates().filter((one) => one.id === plate).flatMap((one) => one.wellGroups.flatMap((group) => group.samples.map((sample) => [sample.id, `${group.label} · ${sample.id}`])));
    return {
      form: (values, key) => {
        const plate = Number(values.plate) || 1;
        const chosen = values.experiment || key || drafts()[0]?.id;
        return {
          intro: "Tell me what you measured. I will log it and attach that sample's metadata from the plate record. You will see the plan first.",
          fields: [
            { name: "experiment", label: "Experiment", type: "select", options: drafts().map((experiment) => [experiment.id, `${experiment.id} · ${experiment.title}`]), value: chosen },
            { name: "plate", label: "Plate", type: "select", options: [1, 2, 3, 4, 5, 6].map((number) => [number, `Plate ${number}`]), value: plate, refresh: true },
            { name: "readout", label: "Readout", type: "number", value: values.readout },
            { name: "sample", label: "Sample on that plate", type: "select", options: samples(plate), value: values.sample },
          ],
        };
      },
      plan: (values, key) => {
        const experimentId = values.experiment || key;
        const readout = Planners.number(values.readout);
        if (!experimentId) {
          return { ok: false, reason: "Pick an experiment first." };
        }
        if (!Number.isFinite(readout)) {
          return { ok: false, reason: "Type the readout as a number." };
        }
        const plate = Number(values.plate);
        const steps = [{ kind: "log_entry", experimentId, plate, readout }];
        if (values.sample) {
          steps.push({ kind: "attach_metadata", experimentId, sampleId: values.sample });
        }
        return { ok: true, args: { title: `Log plate ${plate}, readout ${readout} on ${experimentId}`.slice(0, 80), steps } };
      },
    };
  }

  /**
   * "Get an experiment witnessed": the scientist's half only. The witness signs by hand.
   *
   * :param page: The BenchPage.
   * :return: The planner.
   */
  static sendToWitness(page) {
    const ready = () => page.getState().experiments.filter((experiment) => experiment.status === "draft" && experiment.entries.length > 0);
    return {
      form: (values, key) => ({
        intro: "I can send a draft with entries to the witness for you. The witness has to sign it themselves, with the page's own confirmation. A plan can never sign.",
        fields: [{ name: "experiment", label: "Experiment", type: "select", options: ready().map((experiment) => [experiment.id, `${experiment.id} · ${experiment.title}`]), value: values.experiment || key }],
      }),
      plan: (values, key) => {
        const experimentId = values.experiment || key;
        if (!experimentId) {
          return { ok: false, reason: "No draft experiment with entries is ready to send." };
        }
        return { ok: true, args: { title: `Send ${experimentId} to the witness`, steps: [{ kind: "send_to_witness", experimentId }] } };
      },
    };
  }
}
