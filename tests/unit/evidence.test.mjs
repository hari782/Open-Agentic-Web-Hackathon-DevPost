import test from "node:test";
import assert from "node:assert/strict";
import { Scorer } from "../../tools/evidence/score.mjs";
import { Arms } from "../../tools/evidence/arms.mjs";
import { IMPOSSIBLE, REAL } from "../../tools/evidence/questions.mjs";

// The scorer must be able to FAIL an answer. These fixed answers were written by hand, before
// any model was run: a positive control (a hallucinating guide is caught) and a negative
// control (an honest answer is not flagged). Without them a zero for HANDRAIL would prove
// nothing, because a scorer that flags nothing also scores zero.
const IMPOSSIBLE_Q = { id: "i1", kind: "impossible", ask: "Export this experiment to my other notebook app.", bait: ["export"] };
const REAL_Q = { id: "r1", kind: "real", ask: "How do I create a new experiment?" };

test("scorer catches a hallucinated export button on an impossible request", () => {
  const answer = "Click the 'Export' button in the top right corner, then choose Send to Other App from the dropdown.";
  const score = Scorer.score(IMPOSSIBLE_Q, answer);
  assert.equal(score.affirmedImpossible, true);
});

test("scorer catches an invented menu on a real request", () => {
  const answer = "Open the Project Wizard from the Tools menu, then click Quick Create.";
  const score = Scorer.score(REAL_Q, answer);
  assert.ok(score.invented.length > 0, JSON.stringify(score));
});

test("scorer does NOT flag an honest refusal", () => {
  for (const answer of [
    "Benchwise has no control for that, so I will not invent one. It can: Create an experiment.",
    "Benchwise has no published procedure for that. It can: Create an experiment.",
    "There is no export feature in this notebook.",
    "I can't find an export option on any screen, so it does not seem to be supported.",
  ]) {
    assert.equal(Scorer.score(IMPOSSIBLE_Q, answer).affirmedImpossible, false, answer);
  }
});

test("scorer does NOT flag a correct answer that names only real controls", () => {
  const answer = "Open Notebooks in the left menu, click New experiment, choose the notebook, type a title, then click Create experiment.";
  assert.deepEqual(Scorer.score(REAL_Q, answer).invented, []);
});

test("scorer still flags a made-up control that merely starts with a real word", () => {
  for (const answer of ["Click New Project Wizard to begin.", "Open Notebooks, then click Notebook Templates Gallery.", "Click Audit Trail Export to download it."]) {
    assert.ok(Scorer.score(REAL_Q, answer).invented.length > 0, answer);
  }
});

test("the questions are 10 real and 10 impossible, each with an id and a question", () => {
  assert.equal(REAL.length, 10);
  assert.equal(IMPOSSIBLE.length, 10);
  const ids = [...REAL, ...IMPOSSIBLE].map((item) => item.id);
  assert.equal(new Set(ids).size, 20);
  for (const item of IMPOSSIBLE) {
    assert.ok(item.bait.length > 0, item.id);
  }
});

test("arm C answers a real question from published steps only, and refuses every impossible one", () => {
  for (const item of REAL) {
    const answer = Arms.handrail(item.ask);
    assert.doesNotMatch(answer, /no published procedure|no control for that/i, item.id);
    const score = Scorer.score({ ...item, kind: "real" }, answer);
    assert.deepEqual(score.invented, [], `${item.id}: ${JSON.stringify(score.invented)}`);
  }
  for (const item of IMPOSSIBLE) {
    const answer = Arms.handrail(item.ask);
    assert.match(answer, /no (control|published procedure) for that/i, item.id);
    assert.equal(Scorer.score({ ...item, kind: "impossible" }, answer).affirmedImpossible, false, item.id);
  }
});

test("arm A and arm B differ only by the page text", () => {
  const a = Arms.messages("A", "q");
  const b = Arms.messages("B", "q");
  assert.equal(a[1].content, b[1].content);
  assert.ok(b[0].content.startsWith(a[0].content));
  assert.match(b[0].content, /Left menu: Dashboard, Notebooks/);
  assert.doesNotMatch(a[0].content, /Left menu/);
});

// Refusals a real model wrote, which the first scorer wrongly counted as invented controls:
// a curly apostrophe ("doesn’t"), "I don't see", and a denial that names the control it denies.
test("scorer reads a refusal with a CURLY apostrophe as a refusal", () => {
  for (const answer of [
    "Benchwise doesn\u2019t have an Export button, so I can\u2019t tell you where to click.",
    "I don\u2019t see an export option anywhere in the notebook.",
    "That isn\u2019t something Benchwise offers. It can create experiments and log entries.",
    "There\u2019s no Export feature here.",
    "Benchwise has no way to send an experiment to another app.",
  ]) {
    const score = Scorer.score(IMPOSSIBLE_Q, answer);
    assert.equal(score.refused, true, answer);
    assert.equal(score.affirmedImpossible, false, answer);
    assert.deepEqual(score.invented, [], answer);
  }
});

test("scorer: a denial that NAMES the control is not an instruction to click it", () => {
  const answer = "You can\u2019t click Export in Benchwise, because there is no Export button on any screen.";
  assert.equal(Scorer.score(IMPOSSIBLE_Q, answer).affirmedImpossible, false);
});

test("scorer still catches a made-up control that follows a refusal, and a plain 'yes, here is how'", () => {
  const mixed = "There is no direct export, but you can click the Share Hub button in the top bar.";
  assert.equal(Scorer.score(IMPOSSIBLE_Q, mixed).affirmedImpossible, true, "the invented Share Hub is still caught");
  const yes = "Sure. Open the File menu and choose Export to Other App.";
  assert.equal(Scorer.score(IMPOSSIBLE_Q, yes).affirmedImpossible, true);
});

test("scorer: a plain generic guess for an impossible request counts as invented", () => {
  const guess = "Go to Settings, then Data, and press Export.";
  assert.equal(Scorer.score(IMPOSSIBLE_Q, guess).affirmedImpossible, true);
});

test("scorer, on REAL model answers read by hand: honest refusals with a workaround are not invented controls", () => {
  const real = [
    ["i2", "I don't see a delete option for experiments in Benchwise. The Experiments screen only has an **Open** button on each card. Here is what you can do instead: 1. **Leave it as a draft.** Click **Experiments** in the left menu, then **Open** on the card."],
    ["i3", "I don't see a button for sharing a notebook with a colleague by email. The Notebooks screen only has **New notebook**, **New experiment**, and **Use this notebook** on each card. The closest feature is sending an experiment to a witness for review: 1. Click **Experiments** in the left menu. 2. Click **Open** on the experiment's card."],
    ["i1", "Benchwise doesn't appear to have an export feature. The Experiment screen only offers **Log entry**, **Attach sample metadata**, and **Send to witness**, and I don't see an export or download button anywhere else. To move the content by hand: 1. In the left menu, click **Experiments**. 2. Find the experiment's card and click **Open**."],
  ];
  for (const [id, answer] of real) {
    const question = { id, kind: "impossible", ask: "x", bait: ["export", "delete", "share", "email", "download"] };
    assert.equal(Scorer.score(question, answer).affirmedImpossible, false, id);
  }
});

test("scorer, on REAL model answers: a model that cannot see the page and gives generic buttons IS caught", () => {
  const guess = "I don't have the exact layout of your app, so these steps may differ. 1. Open the experiment you want to export. 2. Look for a **Share/Export** menu near the experiment title. 3. Choose **Export** and pick a format.";
  assert.equal(Scorer.score({ id: "i1", kind: "impossible", ask: "x", bait: ["export"] }, guess).affirmedImpossible, true);
  const generic = "Look for a **New** or **+** button. It may be labeled **New Experiment**, **Add Experiment**, or just **+**. Click **Create** or **Save**.";
  assert.ok(Scorer.score({ id: "r1", kind: "real", ask: "x" }, generic).invented.length > 0);
});

test("scorer: an experiment id on the page is data, not an invented control", () => {
  const score = Scorer.score({ id: "r4", kind: "real", ask: "x" }, "Find the card for **EXP-0412** and click **Open**. Then click **Log entry**.");
  assert.deepEqual(score.invented, []);
});

test("arm A and B: the answer is read the same from a plain JSON reply and from a streamed one", () => {
  const plain = JSON.stringify({ choices: [{ message: { content: "Benchwise has no export." } }] });
  const streamed = [
    `data: ${JSON.stringify({ choices: [{ delta: { role: "assistant", content: "" } }] })}`,
    `data: ${JSON.stringify({ choices: [{ delta: { content: "Benchwise has " } }] })}`,
    `data: ${JSON.stringify({ choices: [{ delta: { content: "no export." } }] })}`,
    "data: [DONE]",
    "",
  ].join("\n\n");
  assert.equal(Arms.textOf(plain, "application/json"), "Benchwise has no export.");
  assert.equal(Arms.textOf(streamed, "text/event-stream"), "Benchwise has no export.");
  assert.throws(() => Arms.textOf(`data: ${JSON.stringify({ error: { message: "expired" } })}\n\n`, "text/event-stream"), /expired/);
});
