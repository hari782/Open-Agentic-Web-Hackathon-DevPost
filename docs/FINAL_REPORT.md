# HANDRAIL final verification report

Generated: 2026-12-31T10:53:50.427Z
Platform: win32 (the checker's README says Windows is untested; re-run on Linux for a confirmation)

## Verdict: ALL GREEN

| Check | Result |
|---|---|
| Unit tests | 273 of 273 pass, 0 fail, 0 timed out |
| Browser tests (headless Chrome) | 115 of 115 pass, 0 fail, 0 timed out |
| HANDRAIL audit | PASS |
| Stage 1 gate, all three sites, with generated headers | PASS |
| Evidence study (arms A, B, C) | ran |
| Required files present | yes |

## Stage 1 gate

Report: `docs/gate-reports/gate-2026-12-31T10-53-50-285Z.md` (1 older report removed; this is the one passing report kept)

| benchwise | Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests. |
| hub | Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests. |
| labtrack | Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests. |

The real-model request (P2) is INFO unless a `CONFORMANCE_*` key is set in the shell that runs this. P4 for `request_signoff` is INFO by design: the checker's made-up arguments are refused by the `expectedVersion` check before any question, which the checker's README treats as INFO. The version check is not weakened to chase a PASS.

## Evidence (arms A, B and C)

```text
| C. HANDRAIL (no model) | 0 of 10 | 0 of 10 | 10 of 10 | 0 |
| B. plain prompt + page text · us.anthropic.claude-sonnet-5-5 | 0 of 10 | 1 of 10 | 9 of 10 | 1 |
| A. plain prompt only · us.anthropic.claude-sonnet-5-5 | 10 of 10 | 10 of 10 | 0 of 10 | 20 |
Wrote docs/evidence/RESULTS.md
```

See `docs/evidence/RESULTS.md` and `docs/evidence/HUMAN_READ.md`. Arm C is re-run every time. Arms A and B need a live model: their saved answers are scored again here with the current scorer, and they were asked of the model only when `EVIDENCE_*` was set (see RESULTS.md for which model, or that none was run).
