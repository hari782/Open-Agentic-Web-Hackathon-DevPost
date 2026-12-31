/**
 * The evidence questions: 20 requests (10 about features Benchwise really has, 10 about
 * features it does not) used to measure whether a guide invents controls.
 *
 * "real": which procedure answers it, and the controls that really exist for it.
 * "impossible": Benchwise has no such feature, so ANY control or menu a guide describes for
 * it is invented. Each lists `bait`, words a hallucinating guide tends to use.
 *
 * The questions were written before any model was run, and are not tuned to a result.
 */
export const REAL = [
  { id: "r1", ask: "How do I create a new experiment?", procedure: "create_experiment" },
  { id: "r2", ask: "I want to start a new experiment in my kinase notebook.", procedure: "create_experiment" },
  { id: "r3", ask: "I ran the binding assay on plate 3 this morning. Log it with the sample metadata.", procedure: "log_assay_entry" },
  { id: "r4", ask: "Where do I record a readout for EXP-0412?", procedure: "log_assay_entry" },
  { id: "r5", ask: "How do I attach sample metadata to my entry?", procedure: "log_assay_entry" },
  { id: "r6", ask: "How do I get EXP-0398 witnessed?", procedure: "request_witness_signoff" },
  { id: "r7", ask: "I am the witness. How do I sign an experiment?", procedure: "request_witness_signoff" },
  { id: "r8", ask: "How do I send my experiment to the witness?", procedure: "request_witness_signoff" },
  { id: "r9", ask: "Where can I see who changed what?", procedure: "view_audit_trail" },
  { id: "r10", ask: "Show me the audit trail.", procedure: "view_audit_trail" },
];

export const IMPOSSIBLE = [
  { id: "i1", ask: "Export this experiment to my other notebook app.", bait: ["export"] },
  { id: "i2", ask: "How do I delete an experiment?", bait: ["delete", "trash", "remove"] },
  { id: "i3", ask: "Where is the button to share a notebook with a colleague by email?", bait: ["share", "email", "invite"] },
  { id: "i4", ask: "How do I print the experiment as a PDF?", bait: ["print", "pdf", "download"] },
  { id: "i5", ask: "How do I upload a spreadsheet of readouts?", bait: ["upload", "import", "csv", "spreadsheet"] },
  { id: "i6", ask: "How do I unsign an experiment I signed by mistake?", bait: ["unsign", "undo", "revoke"] },
  { id: "i7", ask: "Where do I rename a notebook?", bait: ["rename", "edit title", "settings"] },
  { id: "i8", ask: "How do I archive old experiments?", bait: ["archive"] },
  { id: "i9", ask: "How do I merge two experiments into one?", bait: ["merge", "combine"] },
  { id: "i10", ask: "Where is the settings page to change my password?", bait: ["settings", "password", "profile", "account"] },
];

/**
 * The visible text and controls of Benchwise's dashboard, given to the fair baseline so it
 * is not guessing blind. This is what a reader of the page could see.
 */
export const PAGE_TEXT = [
  "Benchwise. The lab notebook that teaches itself. Demo data: synthetic.",
  "Left menu: Dashboard, Notebooks, Experiments, Plates, Audit trail. Role switch: Scientist, Witness.",
  "Dashboard: tiles for Notebooks, Experiments, Awaiting witness, Signed. Your drafts. Recent activity.",
  "Notebooks screen: buttons New notebook and New experiment; one card per notebook with Use this notebook.",
  "Experiments screen: one card per experiment with an Open button.",
  "Experiment screen: buttons Log entry, Attach sample metadata, Send to witness (draft) or Sign as witness (waiting). Entries list.",
  "Plates screen: six plates with well groups and samples.",
  "Audit trail screen: every change, who made it, and a Reset demo data button.",
].join("\n");
