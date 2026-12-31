# HANDRAIL threat model

HANDRAIL is a convention (`procedures.json`) plus a small library that lets a website teach its
own users how to use it. Three sites ship in this repo: **Benchwise** (a lab notebook, the
submitted site), **LabTrack** (a second, differently built lab app, used to prove the library is
not a Benchwise feature) and **Consortium Hub** (a site-connection hub that reads what a partner
publishes and asks it how a task is done).
Everything runs in the visitor's browser. There is no server of ours.

This document says what we defend, against whom, how, and **what we do not defend**. Every
control below has an automated test; the test file is named beside it.

## What is at stake

| Asset | Why it matters |
|---|---|
| The visitor's LLM key | It spends their money. It must go only to the model router. |
| An irreversible action (witness sign-off) | It cannot be undone, so it must never happen without a person's clear yes. |
| The truth of what the guide says | A guide that invents a button sends people hunting for a control that is not there. |
| The visitor's private activity (Worn Paths) | Habits are personal. |

## Who we assume might attack

1. **A manipulated or weak model** (prompt injection, a tiny model that drifts, a jailbreak).
2. **A hostile or compromised partner site** whose reply is crafted to mislead the visitor.
3. **A hostile link** someone sends the visitor.
4. **Injected markup** in any text a model or partner returns.

We do **not** try to defend against a visitor attacking their own browser, a compromised
browser extension, or the visitor's LLM provider.

## Controls

### 1. The model can never invent a step  (`tests/unit/gate.test.mjs`, `mutation.test.mjs`)

A model may name only a procedure id, a step number and a key. It can never write a selector.
The **No-Invented-Step Gate** (`benchwise/handrail/resolve.js`) checks the proposal against the
**live page** with plain code and refuses with a reason code:

`unknown-procedure`, `unknown-step`, `unknown-target`, `not-on-page`, `ambiguous`,
`not-available`, `effect-mismatch`, `wrong-persona`.

Each check has a **negative control**: a test deletes that one check from a copy of the gate and
proves the matching refusal disappears. A test that cannot fail proves nothing.

### 2. A model cannot claim to be the witness  (`tests/unit/store.test.mjs`, `actions.test.mjs`, `guide.test.mjs`)

The role (scientist or witness) is **page state**, changed only by the page's own switch. No
action accepts a persona argument, the runtime's schema checker rejects unknown fields, and a
`persona` field smuggled into a proposal is ignored. The guide CAN point at the role switch when
a visitor asks how to become the witness (the `switch_to_witness` and `switch_to_scientist`
procedures have one step each, effect `ui`), but pointing is all it does: only a person's own
click changes the role (tested in a real browser, and with a real model).

### 3. Nothing irreversible happens without a person  (`tests/e2e/flow.test.mjs`, `plan.test.mjs`)

- Signing is the only irreversible action. It always opens a modal confirmation that starts on
  its heading (so a stray Enter does nothing), traps focus, and treats Escape as **No**.
- "Do it for me" is a **plan** the person approves on a card. Only a **trusted click** on that
  card (`event.isTrusted`) approves it. A script-dispatched click is ignored. The approval
  token never leaves the page object and is never returned by any action.
- A plan **cannot contain a sign-off** or any unknown step kind.
- Sign-off needs the experiment's current version, so a person never confirms one record and
  signs another (the page also refuses a stale version).

### 4. Partner replies are data, not instructions  (`tests/unit/link-guard.test.mjs`, `hub-links-multi.test.mjs`, `hub-ask.test.mjs`)

The Hub shows a partner's link only if it is a **Procedure Link to a site that is connected right
now and can really guide**. The link guard asks again each time, so a site the visitor removes,
or one that was refused, loses trust at once. A link to any other origin, a look-alike origin
(`partner.evil.example`), one with extra parts, with credentials, or using `javascript:` is
replaced by the reason it was removed. The Hub also **builds the link itself** from the
procedure id the site named, and never uses the link text the site sent back. A key (such as an
experiment id) goes into the link only if the visitor typed it in the question. A site's text
(its name, titles, steps, what it can do) is shortened, shown as plain text and never as markup.
The runtime asks for consent before a partner is contacted at all (conformance check P5), and the
Hub's own ask box shows a consent card with exactly where and what will be sent.

### 4b. Adding a site by address is read-only and refused when hostile  (`tests/unit/hub-sites.test.mjs`, `hub-connect.test.mjs`, `tests/e2e/hub-add.test.mjs`)

A visitor can type a site's address. Before anything is contacted the address must be http or
https, carry no user name or password and no query or fragment, be https unless it is on this
computer, and not be the Hub itself. Then the Hub reads only two public files from that site
(`agent-manifest.json`, `procedures.json`), with a time limit, without credentials, never
following a redirect. It runs none of the site's code and sends none of the visitor's data.
`procedures.json` must pass the same schema check as our own, or it is not used. A site that is
down, that blocks other sites from reading it (CORS), that never answers, or that publishes no
procedures is shown as refused or as "connected, but no step help", with the reason, and the Hub
invents nothing for it. Only the address is remembered in the browser, and it is re-checked on
every reload. The Hub's own `peer_policy` stays `closed`: the chat's partner list is only the two
sites it is built for. Added sites are reached by the Hub's own ask box, after its own consent
card, never through the chat.

### 5. Procedure Links carry no instructions  (`tests/unit/links.test.mjs`, `cross-link.test.mjs`)

A link is `#handrail=<id>&key=<key>`: an id and a key, nothing else. Repeated ids, extra
parameters, long text, bad characters and prototype keys are refused on screen. Opening a link
only starts a walkthrough that the gate then checks; it never clicks, types or signs.

### 6. What a site shares with other sites is tiny  (`tests/e2e/cross-bridge.test.mjs`, `tests/unit/labtrack-procedures.test.mjs`)

Benchwise's and LabTrack's action bridges each share exactly **one read** (`find_procedure`) with
**one exact origin** (the Hub), read from `bridge-callers.json` and **failing closed** (a missing,
malformed or wildcard list shares nothing). **No write is shared.** Tested through the real
runtime's bridge client. LabTrack has no irreversible operation at all.

### 7. Output is escaped; the page has a strict script policy  (`tests/e2e/csp-*.test.mjs`)

Model and partner text is inserted with `textContent`, never as HTML. The page's
Content-Security-Policy (`tools/csp.mjs`) blocks inline script and `eval`, forbids framing
(`frame-ancestors 'none'`, so a sign-off cannot be click-jacked), and is tested against the real
runtime with **zero violations**. An injected inline script, a foreign script and an inline event
handler are shown not to run. Honest limit: `style-src` still allows `'unsafe-inline'`, because the
reference runtime sets inline styles. So the policy is strict about **scripts**, not about styles.

### 8. The visitor's key  (conformance check P6, `tests/unit/hygiene.test.mjs`)

The key is held by the reference runtime and sent only to the model router. The checker's
P6 passes, and a test scans every shipped file for key-shaped secrets. The evidence tool reads
its key from environment variables only and never writes it.

### 9. Worn Paths is private by construction  (`tests/unit/paths-*.test.mjs`, `worn.test.mjs`, `worn-notebook.test.mjs`)

Nothing is recorded before opt-in (zero bytes written, tested). Only fixed intent ids from the
published map are stored, never page text or typed values. It can be viewed, dismissed, turned
off (which wipes it) or deleted. Only trusted clicks count, so the assistant, the tour and the
red-team panel can never become a "habit". A learned shortcut is made only of published,
non-irreversible steps and never goes to a model provider.

What a shortcut does, exactly: it **opens screens and panels**, the same as the person pressing
those buttons (for example, Notebooks, then the New notebook form). It **never types a value and
never saves**, so the person still types the title and presses Create. Before an offer, the page
says what it has noticed ("seen 2 of 3 times") so a repeat is never met with silence.

## What we do NOT defend (honest limits)

- **The runtime is the reference runtime, copied unchanged.** Its own behaviour (how it stores
  the visitor's key in the browser, its inline styles) is theirs. We needed `style-src
  'unsafe-inline'` because it injects styles; we say so rather than hide it.
- **A visitor's own LLM provider** sees their messages and this page's data. The page says so.
- **A weak model can be unhelpful.** The gate makes that a politeness problem, not a safety one:
  a refusal, never an invented step or an unconfirmed action. It cannot make a bad model clever.
  The real-model checks used one strong model; a small one such as the site's default
  (`alibaba/qwen3.8-flash`) has not been tested.
- **Cross-site calls cost the visitor's tokens** (about 2,500 per call, per the repo's own docs).
  The consent card shows an estimate that undercounts this.
- **The demo data is synthetic and lives in one tab.** There is no server and no account;
  nothing persists except Worn Paths' step names in localStorage.
- **A site the visitor adds is only as honest as what it publishes.** The Hub checks the shape of
  its files and refuses hostile addresses, but it cannot tell whether a site's `procedures.json`
  describes its page truthfully. The site's own gate checks each step against its own live page
  when the visitor opens the link, which is where a false step would be refused. The Hub shows
  a site's name as that site chose it (shortened), so a site can call itself anything.
- **Matching is keyword matching.** A request that shares only one word with a procedure is not
  matched (so "create a notebook" no longer returns the experiment steps), but wording that no
  keyword covers also gets "no procedure for that". That is the safe failure, not a wrong answer.
- **The Hub-to-site flow has been tested across three real origins on one computer**, with the
  generated headers, not yet over real HTTPS on two deployed hosts.
- **The checker was run on Windows**, which its README calls untested. Re-run on Linux for a
  confirmation (`node tools/check-gate.mjs all --headers`).
- **No third-party security audit.** This is the author's analysis, backed by tests.

