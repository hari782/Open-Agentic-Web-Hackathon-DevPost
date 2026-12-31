# Deploy to Cloudflare Pages (you do this; it needs your own accounts)

Three sites, three Cloudflare Pages projects, on a **personal** account. Do not use a company
account, key, machine or repo for this. Check that your own open-source and own-time rules allow it first.

## 1. Pick the three addresses

Edit `handrail.config.json`, the `prod` block:

```json
"prod": {
  "benchwise": "https://<your-benchwise-project>.pages.dev",
  "hub": "https://<your-hub-project>.pages.dev",
  "labtrack": "https://<your-labtrack-project>.pages.dev"
}
```

These are baked into the Hub's manifest (`allowed_peers`), its `partners.json`, the Benchwise and
LabTrack bridge caller lists (each allows only the Hub), and the Hub's CSP. They must match the real
project addresses exactly (https, no trailing slash). A production CSP never allows plain `http:`.

## 2. Build for production

```text
node tools/sync-runtime.mjs
node tools/build.mjs --env prod
node tools/build.mjs --env prod --check
```

The first build writes the files; `--check` then confirms that what is on disk is exactly what the
production build would write (run `--check` AFTER the build: before it, the files on disk are the
local build and the check correctly fails). This renders the templates, builds both networks, and
writes each site's `_headers` (CORS on the public agent files and the page CSP). Then re-run the
tests; they use the local build, so build `--env local` again afterwards if you keep developing.

## 3. Create the three projects

In Cloudflare: **Workers and Pages > Create > Pages > Direct Upload**.

- Project 1: upload the **`benchwise/`** folder. Production branch is not needed for direct upload.
- Project 2: upload the **`consortium-hub/`** folder.
- Project 3: upload the **`labtrack/`** folder.

Upload only the folder contents. Do not upload `node_modules/`, `_reference/` or `tests/`.
`_headers` must be at the root of each upload (it is, once built).

## 4. Check the live sites

```text
node tools/check-gate.mjs hub --url https://<hub>.pages.dev/
node tools/check-gate.mjs benchwise --url https://<benchwise>.pages.dev/
node tools/check-gate.mjs labtrack --url https://<labtrack>.pages.dev/
```

Set `CONFORMANCE_OTARI_API_KEY` (your own key, in your shell only) first if you want the real
model request to run. Run this from **Linux or WSL** for a trustworthy result: the checker's README
says Windows is untested.

## 5. Keep them live

The sites must stay up through **18 January 2027** (judging week). Add an uptime monitor on both
origins and on `/agent-manifest.json`. No breaking changes after submitting.

## 6. Before you press Submit

- [ ] Open all three live sites in a clean browser profile. The tour runs. The red-team panel blocks everything.
- [ ] On the Hub, **Connected sites** shows Benchwise and LabTrack as connected, with no console error. This is the first run over real HTTPS, so it is worth doing before anything else.
- [ ] Ask both a question on the Hub, follow its link, and land on the right site's guided walkthrough.
- [ ] `docs/DEVPOST_FORM.md` is filled in with your real URLs and Otari email.
- [ ] The video is under 2:00 and uploaded to YouTube from a personal device. Narration: your own voice, or an AI voice-over with captions if the organisers' current rules allow it (read the rules page; this file does not decide that).
- [ ] Every team member has verified their Devpost login. Save a draft early.
