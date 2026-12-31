# HANDRAIL: websites that teach themselves

> HTML made documents linkable. **HANDRAIL makes tasks linkable**, and refuses to invent a
> button that isn't there.

HANDRAIL is an open convention and a small library for the open agentic web. A website
publishes **how it is used, as data** (`procedures.json`). An agent, or a person, can then ask
"how do I do this here?" and get a guided answer: the real control is highlighted on the live
page, and any step the page cannot prove is **refused out loud**, never invented.

Built for the Open Agentic Web Challenge. Apache-2.0.

## What is in this repo

| Folder | What it is |
|---|---|
| `benchwise/` | **The submitted site.** A dense electronic lab notebook that teaches itself. |
| `labtrack/` | A **second, differently built lab app** (projects, protocols, runs, freezer inventory) with its own `procedures.json`. It uses the same guide library, to show HANDRAIL is a library, not a Benchwise feature. |
| `consortium-hub/` | A **site-connection hub**: it reads what each connected site publishes, shows what each shares, asks one on your behalf after a consent card, and hands you that site's own Procedure Link. You can add a site by its address. |
| `benchwise/handrail/` | The library: the gate, spotlight, guide, plan card, Worn Paths, Procedure Links. |
| `tools/` | Build, serve, conformance gate runner, `handrail-audit`, screenshots and the evidence study. |
| `tests/` | Unit tests (jsdom) and browser tests (headless Chrome). Exact counts: `docs/FINAL_REPORT.md`. |
| `docs/` | `threat-model.md`, `JUDGE_OVERVIEW.md`, `DEPLOY.md`, `DEVPOST_FORM.md`, evidence and gate reports. |

`_reference/` (a clone of the official repo, used for the runtime and the checker) is **not** part of
the submission and is git-ignored.

## The five ideas

1. **No-Invented-Step Gate.** A model may name only a procedure id and a step number. Plain
   JavaScript checks it against the **live page** (present, unique, visible, enabled, honest
   effect, right role) and refuses with a reason code. *LLMs explain; JavaScript decides.*
2. **Procedure Links.** `https://site/#handrail=log_assay_entry&key=EXP-0412` opens a guided task.
   A link carries only an id and a key, never instructions.
3. **Worn Paths.** Opt-in, in-browser learning of the steps you repeat. After you repeat a path 3
   times it offers a shortcut that **opens the same screens and forms for you**. It never types and
   never saves: you still fill in and press Create. Before the offer it says "seen 2 of 3 times".
   Counting code, not AI. Steps never go to a model provider.
4. **Do it for me, with a preview card.** The assistant proposes a plan; only a real click on the
   page's own card approves it. A plan can never sign.
5. **Security you can click.** A red-team panel attacks the live page and shows each refusal.

## Run it

Needs Node 22+ and Chrome. No build step for the sites themselves.

```text
npm install
node tools/setup.mjs            # fetch the official repo at the PINNED commit (official.pin.json) into _reference/
node tools/sync-runtime.mjs     # copy the official runtime, unchanged, into all three sites
node tools/build.mjs            # render templates, build the networks and discovery files
node tools/serve.mjs            # Benchwise 127.0.0.1:8080, Hub localhost:8081, LabTrack [::1]:8082
```

Open http://127.0.0.1:8080/ (Benchwise), http://localhost:8081/ (the Hub, with **Connected sites**)
and http://[::1]:8082/ (LabTrack). Press **Take the guided tour** on Benchwise (no key, no AI model, about a minute), or add your
own LLM key under **AI model settings** to talk to the guide. The site never pays for your tokens.

## Verify it

```text
npm test                                      # unit tests
npm run test:e2e                              # browser tests, headless Chrome (each file has a time limit)
npm run audit                                 # procedures.json against the page's source
node tools/check-gate.mjs all --headers       # the OFFICIAL Stage 1 conformance check, all three sites
node tools/evidence/run.mjs                   # the evidence study (arm C needs no key)
```

The Stage 1 check makes one real model request only if you set `CONFORMANCE_OTARI_API_KEY` (or
another `CONFORMANCE_*` provider key) in your shell. Never put a key in a file in this repo.

## Honest limits

- The runtime only works while the tab is open (a spec boundary, not a bug).
- HANDRAIL acts only on a site that installs it. A page cannot script another origin's DOM, and
  an agent that could would be the attack the agentic web must prevent.
- The demo data is synthetic and labelled so on every screen.
- The official checker was run on Windows (its README calls that untested). See `docs/DEPLOY.md`.
- The page's Content-Security-Policy is strict about **scripts** (no inline script, no eval, no framing). Styles still allow inline, because the reference runtime sets them.
- Guided steps move on only after a real click or edit on the highlighted control. They are tested with a scripted browser using real mouse and keyboard input, and the assistant was also tested against a real language model through a small local test server (`tests/llm/`, 34 checks on facts such as what was signed, written and linked, never on the model's wording). That server and its credentials are not part of the public repo, so `npm run test:llm` skips itself unless you point it at an OpenAI-compatible URL of your own (`LOCAL_LLM_TOKEN`, `LOCAL_LLM_MODEL`, `LOCAL_LLM_PORT`). A live model can vary from run to run: a single failure is worth one re-run before it is called a bug. The organisers' Stage 1 check still skips its own real-model request unless you set a `CONFORMANCE_*` key.
- The evidence study (`docs/evidence/RESULTS.md`, with a human read in `HUMAN_READ.md`) ran one model, 20 questions. It shows a pattern and a method, not a statistic, and a small model such as the site's default was not tested.
- See `docs/threat-model.md` for what we do not defend.
