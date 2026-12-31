// Synthetic data for the Consortium Hub. Nothing here is real.

/**
 * What the consortium needs from each partner lab. All values are made up for the demo.
 */
export class HubData {
  static DEMO_LABEL = "Demo data: synthetic, made up for this demo. No real labs or results.";

  /**
   * The fixed question the keyless demo button asks Benchwise for a deliverable that is
   * still needed, and which Benchwise experiment it concerns. Written by the site, in
   * code: no model composes it, and nothing from the page or the visitor is added to it.
   * Only deliverables that are still needed have one.
   */
  static ASKS = {
    "D-101": { experimentId: "EXP-0412", request: "How do we log the ABL1 binding result and attach sample metadata for EXP-0412?" },
    "D-103": { experimentId: "EXP-0413", request: "How do we log the kinetic solubility result and attach sample metadata for EXP-0413?" },
  };

  /**
   * The consortium's deliverables.
   *
   * :return: A fresh list.
   */
  static deliverables() {
    return [
      { id: "D-101", lab: "Northfield Biosciences (fictional)", assay: "ABL1 binding, plate 3", status: "needed", due: "2027-01-20" },
      { id: "D-102", lab: "Harbor Point Labs (fictional)", assay: "SRC binding, series B", status: "delivered", due: "2027-01-15" },
      { id: "D-103", lab: "Kestrel Institute (fictional)", assay: "Kinetic solubility, plate 4", status: "needed", due: "2027-01-25" },
    ];
  }
}
