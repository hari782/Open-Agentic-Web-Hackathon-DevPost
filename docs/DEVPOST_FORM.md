# Devpost form draft (copy into the submission; fill the three placeholders)

Fill in before you submit: `<BENCHWISE_URL>`, `<HUB_URL>`, `<LABTRACK_URL>`, `<REPO_URL>`, `<VIDEO_URL>`, and the Otari
account email if you used Otari. Judges read this form first, then the video, then the site, and
automated tools may search this text, so the keywords below are deliberate.

---

## Project name

HANDRAIL: websites that teach themselves

## One-line pitch (under 200 characters)

An open agentic website that shows you the real button, does the safe steps for you, and refuses to invent a control that isn't there. Tasks become links.

## Judge quick start (read this first)

- **No key?** Open <BENCHWISE_URL> and press **Take the guided tour**. It is labelled "Scripted tour, no AI model": a scripted run of the real guide and the real gate on the real page.
- **Have a key?** Open **AI model settings**, sign in with Otari or paste any OpenAI-compatible key (bring your own key; the site never pays for or sees your tokens), then ask: *"How do I create a new experiment?"* or *"Export this to my other notebook app."* (it will refuse).
- **Cross-site (no key):** open <HUB_URL>. Under **Connected sites**, Benchwise and LabTrack show as connected. Ask *"How can I get the experiment details?"* in the ask box: it routes to the one site that publishes that procedure, shows why, asks your permission on a card, then gives that site's own walkthrough link. Ask *"make me a sandwich"* and nobody is contacted. You can also **add a site by its address**.
- **Cross-site (with a key):** ask the Hub's chat *"How do we get EXP-0398 witnessed?"*, allow the consent card, and follow the Procedure Link back to Benchwise. Ask *"How do I plan a run?"* and it goes to <LABTRACK_URL> instead.
- **Changes last until you reload:** the demo data lives in the tab, and every page says so.
- **Try to break it:** scroll to the red-team panel at the bottom of Benchwise and press the buttons.

## Inspiration: the problem

Complex software is full of features nobody can find. A new scientist in a lab notebook needs to log an assay result, attach sample metadata and get the entry witnessed: four features across three menus, two of which they do not know exist. Help bots make it worse by inventing controls ("click the blue Export button"). There is no Export button. The user hunts, fails, and decides the product is broken.

## What it does

Benchwise is a dense electronic lab notebook that teaches itself. You say what you need in plain words, and the page responds: a halo lands on the real control, the step is read aloud, and on request the assistant does the safe steps for you after you approve a preview card. Ask for something the notebook cannot do and it **refuses on screen, with a reason code**, and lists what it can do. Signing is irreversible, so it always opens its own confirmation.

A second site, **LabTrack**, is a differently built lab app (projects, protocols, runs, a freezer inventory) that uses the same guide library with its own published procedures. A third, **Consortium Hub**, is a site-connection hub: it lists the sites it is connected to, shows what each one shares and what the Hub never does, lets you **add a site by its address**, and asks a site how a task is done (after a consent card; the ask box uses no AI model and no key at all). Each answer comes with a **Procedure Link** to that site's own walkthrough: `#handrail=log_assay_entry&key=EXP-0412`, and a "why this answer" line. HTML made documents linkable. HANDRAIL makes tasks linkable.

**Worn Paths** (opt-in, in your browser) notices steps you repeat, says so while it counts ("seen 2 of 3 times"), and then offers a shortcut that opens the same screens and forms for you. It never types or saves for you. It is counting code, not AI, it stores step names only, and the steps never go to a model provider. The spec says agents could "redesign a web page as it is being used, through analysis of implied context and user behavior"; this is a small, safe, visible version of that.

## How we built it

Agent networks in Neuro SAN HOCON, built to JSON; the official reference runtime copied **unchanged**; vanilla HTML/CSS/ES modules with no build step; three static sites on Cloudflare Pages. The agents run in the visitor's browser on the visitor's key. A deterministic **No-Invented-Step Gate** sits between the model and the page: *LLMs explain; JavaScript decides.*

## Technological Implementation

- Passes the organisers' own Stage 1 conformance script on all three sites (reports in `docs/gate-reports/`).
- The gate has eight reason codes, and **each has a negative control**: a test deletes that one check from a copy of the gate and proves the refusal disappears. 273 unit tests and 115 headless-Chrome tests, plus 34 checks against a real model that run on request (`docs/FINAL_REPORT.md` has the current numbers).
- A real cross-origin call through the runtime's action bridge, to two different partner sites. Each shares exactly **one read** with **one exact origin** and fails closed; no write is shared. The Hub also reads a site's two public files to show what it shares, and refuses hostile addresses before contacting anything.
- A strict **script policy** on the page (no inline script, no eval, no framing; styles still allow inline because the reference runtime needs it), tested against the real runtime with zero violations.

## Design

The page itself changes (halo, filled fields, refusals), not just a chat box. A role switch (Scientist, Witness) shows both sides of one irreversible step. Keyboard-safe dialogs (they start on the heading so a stray Enter never signs; Escape means No), live-region narration, reduced-motion support, and a 360 px layout, all tested.
