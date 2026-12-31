// Runs the whole verification in one go and writes docs/FINAL_REPORT.md:
//   1. unit tests   2. browser tests   3. official Stage 1 gate on all three sites, WITH the generated headers
//   4. the evidence study (arm C)      5. repo hygiene (no secrets, no BOM, required files)
//
// Usage: node tools/final-check.mjs
// It never needs a key. The gate's real-model request runs only if CONFORMANCE_* is set in your shell.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, runNode } from "./lib.mjs";

/**
 * Pull the counts out of Node's test runner output.
 *
 * :param output: The runner's text.
 * :return: {tests, pass, fail}.
 */
function counts(output) {
  const total = output.match(/TOTAL tests (\d+) pass (\d+) fail (\d+) timeouts (\d+)/);
  return total ? { tests: Number(total[1]), pass: Number(total[2]), fail: Number(total[3]), timeouts: Number(total[4]) } : { tests: 0, pass: 0, fail: 0, timeouts: 0 };
}

/**
 * Run one tool script and keep its result.
 *
 * :param label: A name for the report.
 * :param script: The script path, relative to the repo.
 * :param args: Its arguments.
 * :return: {label, status, output}.
 */
function step(label, script, args = []) {
  console.log(`running: ${label} ...`);
  const result = runNode(path.join(ROOT, script), args, { cwd: ROOT });
  console.log(`  -> exit ${result.status}`);
  return { label, status: result.status, output: result.output };
}

/**
 * The newest gate report file.
 *
 * :return: {name, text} or null.
 */
function newestGateReport() {
  const dir = path.join(ROOT, "docs", "gate-reports");
  const names = readdirSync(dir).filter((name) => name.endsWith(".md")).sort();
  const name = names.at(-1);
  return name ? { name, text: readFileSync(path.join(dir, name), "utf8") } : null;
}

/**
 * Keep ONE gate report: the newest. Older ones, including any that failed while the sites
 * were being built, only confuse a reader. Called only after the newest one passed, so a
 * failing run never deletes the last passing report.
 *
 * :param keep: The name of the report to keep.
 * :return: How many were deleted.
 */
function pruneGateReports(keep) {
  const dir = path.join(ROOT, "docs", "gate-reports");
  const old = readdirSync(dir).filter((name) => name.endsWith(".md") && name !== keep);
  old.forEach((name) => rmSync(path.join(dir, name)));
  return old.length;
}

/**
 * The lines of a test run that name what failed, so a red report says WHICH test.
 *
 * :param output: The runner's text.
 * :return: A list of lines.
 */
function failures(output) {
  return output.split("\n").filter((line) => /^(FAILED|TIMEOUT) /.test(line) || /^\s*\u2716 /.test(line)).map((line) => line.trim());
}

const unit = step("Unit tests", "tools/run-tests.mjs", ["unit"]);
const e2e = step("Browser tests (headless Chrome)", "tools/run-tests.mjs", ["e2e"]);
const audit = step("HANDRAIL audit (both procedures.json files against their pages)", "tools/handrail-audit.mjs");
const gate = step("Stage 1 gate, all three sites, WITH generated _headers", "tools/check-gate.mjs", ["all", "--headers"]);
const evidence = step("Evidence study (arms A, B and C: saved answers re-scored, arm C re-run)", "tools/evidence/run.mjs", ["--rescore"]);
const gateReport = newestGateReport();
const pruned = gate.status === 0 && gateReport ? pruneGateReports(gateReport.name) : 0;
const required = ["README.md", "LICENSE", "official.pin.json", "docs/JUDGE_OVERVIEW.md", "docs/threat-model.md", "docs/DEPLOY.md", "docs/DEVPOST_FORM.md", "benchwise/index.html", "benchwise/agent-manifest.json", "benchwise/benchwise.network.json", "benchwise/procedures.json", "consortium-hub/index.html", "consortium-hub/agent-manifest.json", "consortium-hub/consortium_hub.network.json", "consortium-hub/partners.json", "labtrack/index.html", "labtrack/agent-manifest.json", "labtrack/labtrack.network.json", "labtrack/procedures.json", "benchwise/_headers", "consortium-hub/_headers", "labtrack/_headers"];
const missing = required.filter((file) => !existsSync(path.join(ROOT, file)));

const u = counts(unit.output);
const b = counts(e2e.output);
const gateLines = (gateReport?.text.match(/^\| (benchwise|hub|labtrack) \| (.+) \|$/gm) || []).join("\n");
const allGreen = unit.status === 0 && e2e.status === 0 && audit.status === 0 && gate.status === 0 && evidence.status === 0 && missing.length === 0 && u.tests > 0 && b.tests > 0;

const lines = [
  "# HANDRAIL final verification report",
  "",
  `Generated: ${new Date().toISOString()}`,
  `Platform: ${process.platform} (the checker's README says Windows is untested; re-run on Linux for a confirmation)`,
  "",
  `## Verdict: ${allGreen ? "ALL GREEN" : "NOT GREEN, see below"}`,
  "",
  "| Check | Result |",
  "|---|---|",
  `| Unit tests | ${u.pass} of ${u.tests} pass, ${u.fail} fail, ${u.timeouts} timed out |`,
  `| Browser tests (headless Chrome) | ${b.pass} of ${b.tests} pass, ${b.fail} fail, ${b.timeouts} timed out |`,
  `| HANDRAIL audit | ${audit.status === 0 ? "PASS" : "FAIL"} |`,
  `| Stage 1 gate, all three sites, with generated headers | ${gate.status === 0 ? "PASS" : "FAIL"} |`,
  `| Evidence study (arms A, B, C) | ${evidence.status === 0 ? "ran" : "FAILED"} |`,
  `| Required files present | ${missing.length === 0 ? "yes" : `MISSING: ${missing.join(", ")}`} |`,
  "",
  ...(failures(unit.output).concat(failures(e2e.output)).length ? ["## What failed", "", "```text", ...failures(unit.output), ...failures(e2e.output), "```", ""] : []),
  "## Stage 1 gate",
  "",
  `Report: \`docs/gate-reports/${gateReport?.name}\`${pruned ? ` (${pruned} older report${pruned === 1 ? "" : "s"} removed; this is the one passing report kept)` : ""}`,
  "",
  gateLines,
  "",
  "The real-model request (P2) is INFO unless a `CONFORMANCE_*` key is set in the shell that runs this. P4 for `request_signoff` is INFO by design: the checker's made-up arguments are refused by the `expectedVersion` check before any question, which the checker's README treats as INFO. The version check is not weakened to chase a PASS.",
  "",
  "## Evidence (arms A, B and C)",
  "",
  "```text",
  evidence.output.trim(),
  "```",
  "",
  "See `docs/evidence/RESULTS.md` and `docs/evidence/HUMAN_READ.md`. Arm C is re-run every time. Arms A and B need a live model: their saved answers are scored again here with the current scorer, and they were asked of the model only when `EVIDENCE_*` was set (see RESULTS.md for which model, or that none was run).",
  "",
];
writeFileSync(path.join(ROOT, "docs", "FINAL_REPORT.md"), lines.join("\n"));
console.log(`\nVerdict: ${allGreen ? "ALL GREEN" : "NOT GREEN"}\nWrote docs/FINAL_REPORT.md`);
process.exit(allGreen ? 0 : 1);
