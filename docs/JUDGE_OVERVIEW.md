# Judge overview (one page)

**HANDRAIL: websites that teach themselves.** Live site: *(your Benchwise URL)*. Other sites:
*(your Hub URL)* and *(your LabTrack URL)*. Code: *(your public repo)*. Apache-2.0.

## 20 seconds, no key

Open the site and press **▶ Take the guided tour**. It is labelled **"Scripted tour, no AI
model"** because that is what it is: a scripted run of the *real* guide and the *real* gate on the
*real* page. You will see a halo land on a real control, then a request the notebook cannot do get
**refused on screen with a reason code**. Nothing is invented.

## The problem

Complex software is full of features nobody can find. A help bot that cannot see the page has to
guess, and a guess sounds sure: "click the blue Export button". There is no Export button. The
user hunts, fails, and decides the product is broken. A stronger model that is shown the page
text guesses less, but nothing STOPS it from guessing: the answer is only as safe as the model's
mood. HANDRAIL does not depend on the model's mood (see `docs/evidence/RESULTS.md` for what was
measured, and what was not).

## What is new

- **The gate.** A model may only name a published procedure and step. Plain JavaScript checks it
  against the live page and refuses what it cannot prove. Eight reason codes, each with a test
  that proves the check can still fail.
- **Procedure Links.** `#handrail=log_assay_entry&key=EXP-0412` makes a *task* linkable, the way
  HTML made documents linkable. The Hub is a site-connection hub: it shows which sites it is
  connected to and what each shares, asks the one you pick (after a consent card), and gives back
  that site's own link. LabTrack, a differently built app, uses the same library, and you can add
  a site by its address.
- **Worn Paths.** The spec's own sentence, "analysis of implied context and user behavior": the page
  notices steps you repeat, says "seen 2 of 3", then offers a shortcut that opens the same screens
  and forms (it never types or saves for you). Opt-in, counting code, step names only.
- **Do it for me, safely.** The assistant proposes a plan; only a real click on the page's card
  approves it; a plan can never sign. Signing has its own confirmation.

## Where to look, by criterion

| Criterion | Evidence |
|---|---|
| Technological Implementation | Reference runtime copied unchanged; Stage 1 PASS on all three sites (`docs/gate-reports/`); 8-code gate with negative controls; real cross-origin bridge to two partners; strict script policy (no inline script, no eval, no framing) tested with zero violations. |
| Design | The page itself changes (halo, filled fields, refusals), not just a chat box. Keyboard-safe dialogs, reduced motion, mobile. |
| Potential Impact | A library any site can adopt: one folder, one data file. A site publishes how it is used; any agent can ask. |
| Quality of the Idea | Tasks as links; the refusal is the product; learning from behaviour with consent. |

## The red-team panel

Scroll to the bottom of Benchwise and press the buttons. Seven live attacks, each shows
**BLOCKED** and why: invent a feature, invent a step, name an unpublished procedure, claim to be
the witness, sign a stale record, hide a sign-off inside a plan, run a plan nobody approved.

## Not WalkMe

Digital-adoption tools are closed vendor overlays, scripted by one company, invisible to other
sites' agents and unable to understand plain language. HANDRAIL is an **open data file the site
owns**, callable by any agent, and **verified against the live page at run time**.

## Honest limits

See `docs/threat-model.md` and the README. In short: the runtime works while the tab is open; the
guide acts only on a site that installs it; the data is synthetic; the checker ran on Windows.
