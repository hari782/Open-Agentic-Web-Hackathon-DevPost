/**
 * The scripted tour's script: what a keyless visitor sees, in order, and what each caption
 * says. Plain data. Each beat is ONE of:
 *   ask:  run a request through the real guide (search, then the gate) and show a step;
 *   go:   open a screen, as a click on the menu would;
 *   open: open one experiment, as its Open button would;
 *   plan: propose a plan, so the page's own preview card appears (never approved);
 *   hook: a stage the page provides (sign-off dialog, Worn Paths, Procedure Link, Hub).
 * "key" and "step" go with "ask". No beat ever signs, saves, approves or clicks anything.
 */
export class TourScript {
  static LABEL = "Scripted tour, no AI model";

  /**
   * The plan the tour shows on the page's own preview card. It is only ever proposed and
   * then withdrawn: the tour never approves it.
   */
  static PLAN = {
    title: "Create Drug Discovery with a Compound Analysis experiment",
    steps: [
      { kind: "create_notebook", title: "Drug Discovery", project: "Pharma" },
      { kind: "create_experiment", notebook: "last", title: "Compound Analysis" },
    ],
  };

  static BEATS = [
    { caption: "Scripted tour, no AI model. A new scientist asks: How do I create a new experiment?", ask: "How do I create a new experiment?", step: 1 },
    { caption: "Benchwise points at the real Notebooks control. Nothing is invented: the page's gate checked it first.", go: "notebooks" },
    { caption: "Step 2. The page opens it, and the halo moves to the real New experiment button.", ask: "How do I create a new experiment?", step: 2 },
    { caption: "Next, logging an assay result with plate metadata.", ask: "I ran the binding assay on plate 3. Log it with the sample metadata.", step: 1 },
    { caption: "It opens Experiments, and the halo goes to the Open button of the one experiment that was named.", go: "experiments" },
    { caption: "Step 2, for EXP-0412 only. Three experiments have an Open button, and it picked the right one.", ask: "I ran the binding assay on plate 3. Log it with the sample metadata.", step: 2, key: "EXP-0412" },
    { caption: "Now the experiment is open, and the halo is on the real Log entry button.", open: "EXP-0412", ask: "I ran the binding assay on plate 3. Log it with the sample metadata.", step: 3, key: "EXP-0412" },
    { caption: "Do it for me: the page shows a preview card, and nothing runs until you press its button.", plan: true },
    { caption: "Signing cannot be undone, so the page asks first. The tour answers No.", hook: "signDialog" },
    { caption: "Worn Paths notices a routine you repeat. This is a recorded demo, not your history.", hook: "worn" },
    { caption: "A Procedure Link is a web address that starts a walkthrough. Opening one now.", hook: "link" },
    { caption: "A request the notebook cannot do: export to another app.", ask: "Export this experiment to my other notebook app.", step: 1 },
    { caption: "Last, the Consortium Hub: a second site that asks Benchwise how a task is done.", hook: "hub" },
  ];
}
