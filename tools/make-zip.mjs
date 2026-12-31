// Build HANDRAIL.zip next to the HANDRAIL folder, WITHOUT node_modules, _reference, .git or the
// private owner/ notes. Copies to a staging folder first so nothing is excluded by accident.
//
// Usage: node tools/make-zip.mjs <out-file> [--with-local-llm]
//   By default the local model-testing setup (.env and .devllm/) is LEFT OUT, so a zip made for
//   the public or for judges can never carry it. With --with-local-llm they are included, for a
//   teammate who will test with a real model. Even then: no node_modules anywhere (the test
//   server installs its own with npm install), no saved transcripts, and no credentials, because
//   those live in the person's own home folder, never in this repo.
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { ROOT } from "./lib.mjs";

const out = process.argv[2];
const withLocalLlm = process.argv.includes("--with-local-llm");
const ALWAYS_SKIP = new Set(["node_modules", "_reference", ".git", "owner"]);
const LOCAL_ONLY = new Set([".devllm", ".env"]);
const stage = mkdtempSync(path.join(os.tmpdir(), "handrail-zip-"));
const target = path.join(stage, "HANDRAIL");
const zip = path.join(path.dirname(ROOT), "HANDRAIL.zip");
const lines = [`local model setup included: ${withLocalLlm}`];

/**
 * Decide whether one file or folder goes in the zip.
 *
 * :param source: The absolute path being copied.
 * :return: True to copy it.
 */
function wanted(source) {
  const name = path.basename(source);
  const relative = path.relative(ROOT, source).split(path.sep).join("/");
  if (ALWAYS_SKIP.has(name)) {
    return false;
  }
  if (LOCAL_ONLY.has(name) && relative === name) {
    return withLocalLlm;
  }
  // Saved model transcripts are generated, large and may hold the visitor's test messages.
  if (relative.startsWith(".devllm/out") || relative === "llm-transcript.jsonl") {
    return false;
  }
  return true;
}
// Never zip stale generated files: a Hub copy of a shared file once shipped out of date.
// Sync and build first, and refuse to zip if either fails.
for (const script of ["sync-runtime.mjs", "build.mjs"]) {
  const run = spawnSync(process.execPath, [path.join(ROOT, "tools", script)], { encoding: "utf8", cwd: ROOT });
  lines.push(`${script} exit ${run.status}`);
  if (run.status !== 0) {
    writeFileSync(out, `${lines.join("\n")}\n${(run.stdout || "").slice(-800)}\nREFUSED: not zipping\nDONE\n`, "utf8");
    process.exit(1);
  }
}
try {
  cpSync(ROOT, target, { recursive: true, filter: wanted });
  rmSync(zip, { force: true });
  // bsdtar (tar.exe, built into Windows 10+) writes forward-slash paths, which every unzip tool
  // understands. Windows PowerShell 5.1's Compress-Archive writes backslashes, which unzip on
  // macOS and Linux turns into files literally named "HANDRAIL\docs\...".
  const result = spawnSync("tar.exe", ["-a", "-c", "-f", zip, "-C", stage, "HANDRAIL"], { encoding: "utf8" });
  lines.push(`tar exit ${result.status}`, (result.stderr || "").trim());
  lines.push(`zip exists ${existsSync(zip)}, ${existsSync(zip) ? Math.round(statSync(zip).size / 1024) : 0} KB`);
  const count = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => sum + (entry.isDirectory() ? count(path.join(dir, entry.name)) : 1), 0);
  lines.push(`files staged ${count(target)}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
writeFileSync(out, `${lines.join("\n")}\nDONE\n`, "utf8");
