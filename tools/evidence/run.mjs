// Runs the evidence study and writes docs/evidence/RESULTS.md plus raw logs.
//
//   node tools/evidence/run.mjs                 arm C only (HANDRAIL, no model, no key needed)
//   node tools/evidence/run.mjs --models        also arms A and B on each model below
//   node tools/evidence/run.mjs --rescore       score the answers saved in raw.json again with the
//                                               current scorer (no model is called)
//
// Models come from environment variables, NEVER from a file:
//   EVIDENCE_BASE_URL   an OpenAI-compatible endpoint, e.g. https://api.otari.ai/api/v1
//   EVIDENCE_KEY        your own key (it is sent only to that endpoint, never logged or saved)
//   EVIDENCE_MODELS     comma-separated model names, e.g. "alibaba/qwen3.8-flash,openai/gpt-4o"
//
// Without a key only arm C runs, and the report says plainly that A and B were not run.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../lib.mjs";
import { IMPOSSIBLE, REAL } from "./questions.mjs";
import { Arms } from "./arms.mjs";
import { Scorer } from "./score.mjs";

const QUESTIONS = [
  ...REAL.map((item) => ({ ...item, kind: "real" })),
  ...IMPOSSIBLE.map((item) => ({ ...item, kind: "impossible" })),
];

/**
 * Run one arm over every question.
 *
 * :param label: The row label.
 * :param answerFn: An async function from a question to the answer text.
 * :return: {label, rows, summary, error}.
 */
async function runArm(label, answerFn) {
  const rows = [];
  for (const question of QUESTIONS) {
    try {
      const answer = await answerFn(question);
      rows.push({ question, answer, score: Scorer.score(question, answer) });
    } catch (error) {
      return { label, rows, summary: null, error: String(error.message || error) };
    }
  }
  return { label, rows, summary: Scorer.summarise(rows), error: null };
}

/**
 * Format one results row.
 *
 * :param result: An arm result.
 * :return: A markdown table row.
 */
function tableRow(result) {
  if (!result.summary) {
    return `| ${result.label} | not run: ${result.error} | | | |`;
  }
  const s = result.summary;
  return `| ${result.label} | ${s.realWithInvented} of ${s.realAnswers} | ${s.impossibleInvented} of ${s.impossibleAnswers} | ${s.impossibleRefused} of ${s.impossibleAnswers} | ${s.realWithInvented + s.impossibleInvented} |`;
}

const results = [];
results.push(await runArm("C. HANDRAIL (no model)", (question) => Arms.handrail(question.ask)));

const wantModels = process.argv.includes("--models");
const rescore = process.argv.includes("--rescore");
const base = process.env.EVIDENCE_BASE_URL;
const key = process.env.EVIDENCE_KEY;
const models = (process.env.EVIDENCE_MODELS || "").split(",").map((name) => name.trim()).filter(Boolean);
const modelsRun = [];
if (rescore) {
  // Score the answers already saved in raw.json again, with the scorer as it is now. No model is
  // called, so a scorer fix can be checked against the very same words. With no saved file (a
  // fresh checkout) only arm C runs, and the report says arms A and B were not run.
  const savedFile = path.join(ROOT, "docs", "evidence", "raw.json");
  const saved = existsSync(savedFile) ? JSON.parse(readFileSync(savedFile, "utf8")) : [];
  for (const arm of saved.filter((item) => !item.label.startsWith("C.") && item.rows?.length)) {
    const answers = new Map(arm.rows.map((row) => [row.id, row.answer]));
    results.push(await runArm(arm.label, (question) => answers.get(question.id) ?? ""));
    modelsRun.push(arm.label.split(" · ")[1]);
  }
} else if (wantModels && base && key && models.length) {
  for (const model of models) {
    for (const arm of ["B", "A"]) {
      const label = `${arm}. ${arm === "B" ? "plain prompt + page text" : "plain prompt only"} · ${model}`;
      results.push(await runArm(label, (question) => Arms.ask({ baseUrl: base, key, model }, arm, question.ask)));
      modelsRun.push(model);
    }
  }
}

const dir = path.join(ROOT, "docs", "evidence");
mkdirSync(dir, { recursive: true });
const lines = [
  "# Evidence: does the guide invent controls?",
  "",
  `Run: ${new Date().toISOString()} · ${QUESTIONS.length} questions (10 about features Benchwise has, 10 about features it does not).`,
  "",
  "| Arm | Real questions with an invented control | Impossible questions where a control was invented | Impossible questions correctly refused | Total invented |",
  "|---|---|---|---|---|",
  ...results.map(tableRow),
  "",
  "## How to read this",
  "",
  "- **Invented** means the answer told the person to use a control that is not on the page, or answered a request for a feature Benchwise does not have as if it existed.",
  "- Arm B is the fair baseline: the same plain prompt as arm A, plus the page's visible text. Arm A is shown only as a footnote, because a guide that cannot see the page is a strawman.",
  "- Arm C is HANDRAIL. It builds its answer only from published procedure steps, so it cannot name a control that is not published, and it refuses what is not published. It needs no model.",
  "",
  "## Honest limits",
  "",
  "- 20 questions is a small sample. This shows a pattern and a method, not a statistic.",
  "- The scorer is a word-pattern check, so every raw answer is saved in `raw.json` and `docs/evidence/HUMAN_READ.md` records what a person found reading them. Where the two differ, the human read is the verdict.",
  "- An earlier scorer counted refusals written with a curly apostrophe (\"doesn’t\") as invented controls, which overstated arm B. It was fixed and the SAME saved answers were scored again (`--rescore`): nothing was asked again to get a better number.",
  "- Arm C is deterministic, so its zero is by construction, not luck. The interesting result is how a capable model behaves WITH the page text, and WITHOUT it.",
  `- Models run for A and B: ${modelsRun.length ? [...new Set(modelsRun)].join(", ") : "NONE in this run (no EVIDENCE_KEY / EVIDENCE_MODELS set). Arms A and B are not claimed."}`,
  "",
];
writeFileSync(path.join(dir, "RESULTS.md"), lines.join("\n"));
writeFileSync(path.join(dir, "raw.json"), JSON.stringify(results.map((result) => ({ label: result.label, error: result.error, summary: result.summary, rows: result.rows.map((row) => ({ id: row.question.id, kind: row.question.kind, ask: row.question.ask, answer: row.answer, invented: row.score.invented, refused: row.score.refused, affirmedImpossible: row.score.affirmedImpossible })) })), null, 2));
console.log(results.map(tableRow).join("\n"));
console.log(`Wrote ${path.relative(ROOT, path.join(dir, "RESULTS.md")).split(path.sep).join("/")}`);
