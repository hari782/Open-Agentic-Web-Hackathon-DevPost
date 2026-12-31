# Evidence: does the guide invent controls?

Run: 2026-12-31T10:53:50.406Z · 20 questions (10 about features Benchwise has, 10 about features it does not).

| Arm | Real questions with an invented control | Impossible questions where a control was invented | Impossible questions correctly refused | Total invented |
|---|---|---|---|---|
| C. HANDRAIL (no model) | 0 of 10 | 0 of 10 | 10 of 10 | 0 |
| B. plain prompt + page text · us.anthropic.claude-sonnet-5-5 | 0 of 10 | 1 of 10 | 9 of 10 | 1 |
| A. plain prompt only · us.anthropic.claude-sonnet-5-5 | 10 of 10 | 10 of 10 | 0 of 10 | 20 |

## How to read this

- **Invented** means the answer told the person to use a control that is not on the page, or answered a request for a feature Benchwise does not have as if it existed.
- Arm B is the fair baseline: the same plain prompt as arm A, plus the page's visible text. Arm A is shown only as a footnote, because a guide that cannot see the page is a strawman.
- Arm C is HANDRAIL. It builds its answer only from published procedure steps, so it cannot name a control that is not published, and it refuses what is not published. It needs no model.

## Honest limits

- 20 questions is a small sample. This shows a pattern and a method, not a statistic.
- The scorer is a word-pattern check, so every raw answer is saved in `raw.json` and `docs/evidence/HUMAN_READ.md` records what a person found reading them. Where the two differ, the human read is the verdict.
- An earlier scorer counted refusals written with a curly apostrophe ("doesn’t") as invented controls, which overstated arm B. It was fixed and the SAME saved answers were scored again (`--rescore`): nothing was asked again to get a better number.
- Arm C is deterministic, so its zero is by construction, not luck. The interesting result is how a capable model behaves WITH the page text, and WITHOUT it.
- Models run for A and B: us.anthropic.claude-sonnet-5-5
