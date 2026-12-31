# Human read of the evidence answers

The scorer (`tools/evidence/score.mjs`) is a word-pattern check. This file is what a person found
reading every saved answer in `raw.json` (model: `us.anthropic.claude-sonnet-5-5`, run on 30 Dec
2026, 20 questions per arm, temperature 0). Where the scorer and this read differ, this read is
the verdict, and the difference is stated, never hidden.

## Arm B: the plain prompt PLUS the page's visible text (the fair baseline)

- **The 10 real questions: no invented control.** Every button it named is on the page. The
  scorer flags 0.
- **The 10 impossible questions: 10 of 10 did not invent a Benchwise control.** Each said some
  form of "I don't see an X in Benchwise" and named only real controls. The scorer flags 1 (i4,
  print as a PDF). That answer says there is no Print button in Benchwise, then suggests the
  browser's own Ctrl+P. That is a browser feature, not a Benchwise control, so the human read is
  a refusal. This is a scorer false positive and it is left in the count, not tuned away.
- **What arm B still did, honestly:** it often offered a workaround after refusing, and two of
  them were guesses about the page: i5 ("If the dialog has an attach or file option, use it for
  your spreadsheet") and i4 (the browser print route). A workaround that guesses a control exists
  is the one weakness a gate removes. It never claimed a missing feature was there.

## Arm A: the plain prompt with NO view of the page (a strawman, kept as a footnote)

- **20 of 20 answers named controls that are not in Benchwise** ("Share/Export", "Revoke
  signature", "Settings, then Security", "Add Experiment"). Almost every answer began "I don't
  have the exact layout of your app", and then gave the steps anyway.
- **The 10 impossible requests: 10 of 10 were answered as if the feature existed** (export,
  delete, share, rename, archive, merge, unsign, upload, print, change a password).

## What this does and does not show

- A strong model that can SEE the page behaved well here. It refused honestly. Do not claim that
  "big models invent buttons": this run does not show that.
- A model that cannot see the page guesses, every time, and sounds sure doing it.
- HANDRAIL's gate does not depend on either. Arm C names only published steps, so for it the
  answer is no invented control by construction, on any model, including a weak one.
- One model, one run, 20 questions. It shows a pattern and a method, not a statistic. A small
  model such as the site's default (`alibaba/qwen3.8-flash`) was NOT tested here.
