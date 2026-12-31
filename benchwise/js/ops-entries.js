import { NotebookStore } from "./store.js";
import { Seed } from "./seed.js";

/**
 * Entry operations: assay entries and plate metadata. Installed on NotebookStore.prototype.
 */
const EntryOps = {
  /**
   * Log an assay entry on an experiment.
   *
   * :param args: {experimentId, plate, readout, notes}.
   * :param via: "person" or "agent".
   * :return: {ok: true, entry, version} or a refusal.
   */
  saveEntry(args, via = "person") {
    const bad = NotebookStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const experiment = this.experiment(args?.experimentId);
    if (!experiment) {
      return NotebookStore.refuse("That experiment does not exist.", "experimentId");
    }
    if (experiment.status !== "draft") {
      return NotebookStore.refuse(`${experiment.id} is ${NotebookStore.statusWords(experiment.status)}, so it can no longer be edited.`, "experimentId");
    }
    const plate = args?.plate;
    if (!Number.isInteger(plate) || plate < 1 || plate > Seed.PLATE_COUNT) {
      return NotebookStore.refuse(`Plate must be a whole number from 1 to ${Seed.PLATE_COUNT}.`, "plate");
    }
    const readout = args?.readout;
    if (typeof readout !== "number" || !Number.isFinite(readout) || readout < 0 || readout > 10000) {
      return NotebookStore.refuse("Readout must be a number from 0 to 10000.", "readout");
    }
    const notes = typeof args?.notes === "string" ? args.notes.trim() : "";
    if (notes.length > 280) {
      return NotebookStore.refuse("Notes can be up to 280 characters.", "notes");
    }
    const entry = {
      id: `E-${experiment.entries.length + 1}`,
      plate: plate,
      readout: readout,
      notes: notes,
      metadata: null,
      by: this.persona,
      via: via,
      at: this.clock(),
    };
    experiment.entries.push(entry);
    experiment.version += 1;
    this.record(via, "entry.save", `${experiment.id} entry ${entry.id} on plate ${plate}`);
    return { ok: true, entry: { ...entry }, version: experiment.version };
  },

  /**
   * Read one sample's metadata from the plate record. This is the only source of
   * metadata values, so every value can be cited to its record.
   *
   * :param plateNumber: The plate, 1 to 6.
   * :param sampleId: A sample id on that plate, such as S-1B1.
   * :return: {ok: true, sample, source} or a refusal.
   */
  plateSample(plateNumber, sampleId) {
    const plate = this.plates.find((candidate) => candidate.id === plateNumber);
    if (!plate) {
      return NotebookStore.refuse("That plate does not exist.", "plate");
    }
    for (const group of plate.wellGroups) {
      const sample = group.samples.find((candidate) => candidate.id === sampleId);
      if (sample) {
        return {
          ok: true,
          sample: { ...sample, metadata: { ...sample.metadata } },
          source: `${plate.barcode} / ${group.label} (${group.wells}) / ${sample.id}`,
        };
      }
    }
    return NotebookStore.refuse(`Plate ${plateNumber} has no sample ${sampleId}.`, "sampleId");
  },

  /**
   * Attach a plate sample's metadata to an entry, copied from the plate record.
   *
   * :param args: {experimentId, entryId, sampleId}.
   * :param via: "person" or "agent".
   * :return: {ok: true, metadata, source, version} or a refusal.
   */
  attachMetadata(args, via = "person") {
    const bad = NotebookStore.checkVia(via);
    if (bad) {
      return bad;
    }
    const experiment = this.experiment(args?.experimentId);
    if (!experiment) {
      return NotebookStore.refuse("That experiment does not exist.", "experimentId");
    }
    if (experiment.status !== "draft") {
      return NotebookStore.refuse(`${experiment.id} is ${NotebookStore.statusWords(experiment.status)}, so it can no longer be edited.`, "experimentId");
    }
    const entry = experiment.entries.find((candidate) => candidate.id === args?.entryId);
    if (!entry) {
      return NotebookStore.refuse("That entry does not exist.", "entryId");
    }
    const found = this.plateSample(entry.plate, args?.sampleId);
    if (!found.ok) {
      return found;
    }
    entry.metadata = { sampleId: found.sample.id, ...found.sample.metadata, source: found.source };
    experiment.version += 1;
    this.record(via, "entry.metadata", `${experiment.id} entry ${entry.id} metadata from ${found.source}`);
    return { ok: true, metadata: { ...entry.metadata }, source: found.source, version: experiment.version };
  },
};

Object.assign(NotebookStore.prototype, EntryOps);
