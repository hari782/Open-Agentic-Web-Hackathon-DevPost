// Synthetic demo data for Benchwise. Nothing here is a real compound, plate or result.
// The page says so on screen (see DEMO_LABEL).

/**
 * Deterministic seed data for the demo notebook.
 */
export class Seed {
  /**
   * The label shown wherever data appears, so nobody mistakes it for real lab records.
   */
  static DEMO_LABEL = "Demo data: synthetic, made up for this demo. No real compounds or results.";

  /**
   * The persona the page starts in.
   */
  static START_PERSONA = "scientist";

  /**
   * How many plates the demo has.
   */
  static PLATE_COUNT = 6;

  /**
   * The notebooks the demo starts with.
   *
   * :return: A fresh list, so callers may change it.
   */
  static notebooks() {
    return [
      { id: "nb-kinase", title: "Kinase inhibitor screen", project: "Oncology" },
      { id: "nb-solub", title: "Solubility and formulation", project: "Chemistry" },
      { id: "nb-assay", title: "Assay development", project: "Platform" },
    ];
  }

  /**
   * Build the six demo plates. Each plate has well groups, each group has samples, and
   * each sample has its own metadata, so the data sits three levels below the plate.
   *
   * :return: The plates, with the same content on every call.
   */
  static plates() {
    const assays = [
      "ABL1 binding (fluorescence polarisation)",
      "ABL1 binding (fluorescence polarisation)",
      "ABL1 binding (fluorescence polarisation)",
      "Kinetic solubility (nephelometry)",
      "Kinetic solubility (nephelometry)",
      "Buffer panel (fluorescence polarisation)",
    ];
    const groups = [
      { id: "A", label: "Controls", wells: "A1 to A6" },
      { id: "B", label: "Series A", wells: "B1 to B12" },
      { id: "C", label: "Series B", wells: "C1 to C12" },
    ];
    const buffers = ["HEPES 50 mM pH 7.4", "Tris 25 mM pH 8.0", "PBS pH 7.4"];
    const plates = [];
    for (let number = 1; number <= Seed.PLATE_COUNT; number += 1) {
      const wellGroups = groups.map((group, groupIndex) => {
        const samples = [1, 2].map((sampleNumber) => {
          const serial = number * 10 + groupIndex * 2 + sampleNumber;
          return {
            id: `S-${number}${group.id}${sampleNumber}`,
            compound: `BW-${group.id}${100 + serial}`,
            role: group.id === "A" ? "control" : "test compound",
            metadata: {
              concentrationUm: [0.1, 1, 10, 30][(serial + sampleNumber) % 4],
              buffer: buffers[(number + groupIndex) % buffers.length],
              temperatureC: 20 + ((number + groupIndex) % 3) * 2,
              supplier: "Synthetic Reagents Ltd (fictional)",
              lot: `L-${2600 + serial}`,
            },
          };
        });
        return { id: group.id, label: group.label, wells: group.wells, samples: samples };
      });
      plates.push({
        id: number,
        barcode: `BW-PL-${String(number).padStart(4, "0")}`,
        assay: assays[number - 1],
        wellGroups: wellGroups,
      });
    }
    return plates;
  }

  /**
   * The experiments the demo starts with. EXP-0398 already waits for a witness, so a
   * judge can try the sign-off straight away. Reset demo brings it back.
   *
   * :return: A fresh list.
   */
  static experiments() {
    return [
      {
        id: "EXP-0412",
        notebookId: "nb-kinase",
        title: "ABL1 binding assay, series A",
        status: "draft",
        version: 3,
        witnessRequestedBy: null,
        signedBy: null,
        signedAt: null,
        entries: [
          { id: "E-1", plate: 1, readout: 412.5, notes: "Pilot run, controls in range.", metadata: null, by: "scientist", via: "person", at: "2026-12-14T09:12:00.000Z" },
          { id: "E-2", plate: 2, readout: 398.1, notes: "Repeat with fresh buffer.", metadata: null, by: "scientist", via: "person", at: "2026-12-15T10:03:00.000Z" },
        ],
      },
      {
        id: "EXP-0413",
        notebookId: "nb-solub",
        title: "Aqueous solubility, lead BW-B113",
        status: "draft",
        version: 1,
        witnessRequestedBy: null,
        signedBy: null,
        signedAt: null,
        entries: [
          { id: "E-1", plate: 4, readout: 87.0, notes: "Kinetic read at 2 h.", metadata: null, by: "scientist", via: "person", at: "2026-12-16T14:20:00.000Z" },
        ],
      },
      {
        id: "EXP-0398",
        notebookId: "nb-assay",
        title: "Buffer optimisation, FP readout",
        status: "awaiting_witness",
        version: 5,
        witnessRequestedBy: "scientist",
        signedBy: null,
        signedAt: null,
        entries: [
          { id: "E-1", plate: 6, readout: 455.9, notes: "Best signal window so far.", metadata: null, by: "scientist", via: "person", at: "2026-12-10T11:45:00.000Z" },
        ],
      },
    ];
  }

  /**
   * The audit trail the demo starts with.
   *
   * :return: A fresh list, oldest first.
   */
  static audit() {
    return [
      { id: 1, at: "2026-12-10T11:46:00.000Z", actor: "scientist", via: "person", action: "entry.save", detail: "EXP-0398 entry E-1 on plate 6" },
      { id: 2, at: "2026-12-10T11:50:00.000Z", actor: "scientist", via: "person", action: "witness.request", detail: "EXP-0398 sent to the witness" },
    ];
  }
}
