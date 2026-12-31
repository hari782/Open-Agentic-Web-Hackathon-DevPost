// HANDRAIL audit: does procedures.json match the page it describes?
//
// The gate checks every step against the LIVE page at run time. This checks the same
// contract at build time, from the source files, so a renamed button or a forgotten mark is
// caught before anyone deploys. It reads only files; it runs no browser.
//
// Usage: node tools/handrail-audit.mjs [--json]    (exit 0 = clean, exit 1 = problems)
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AuditChecks } from "./audit-checks.mjs";
import { SITES } from "./lib.mjs";

const SKIP = new Set(["runtime", "node_modules", "bridge", "handrail", "fx"]);

/**
 * List the page's own source files (not the runtime and not generated files).
 *
 * :param dir: The site folder.
 * :return: A list of file paths.
 */
export function sources(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP.has(name)) {
        found.push(...sources(full));
      }
    } else if ([".js", ".html"].includes(path.extname(name)) && !/^(site|site-actions)\.js$/.test(name)) {
      found.push(full);
    }
  }
  return found;
}

/**
 * Read one site's sources and audit its procedures.json.
 *
 * :param dir: The site folder (Benchwise by default).
 * :return: {problems, notes, checked}.
 */
export function auditSite(dir = SITES.benchwise) {
  const doc = JSON.parse(readFileSync(path.join(dir, "procedures.json"), "utf8"));
  const files = sources(dir);
  const lines = files.flatMap((file) => readFileSync(file, "utf8").split("\n").map((text) => ({ file, text })));
  return { ...AuditChecks.run(doc, lines), checked: { targets: Object.keys(doc.targets).length, procedures: Object.keys(doc.procedures).length, files: files.length } };
}

/**
 * Read the Benchwise sources and audit its procedures.json.
 *
 * :return: {problems, notes, checked}.
 */
export function auditBenchwise() {
  return auditSite(SITES.benchwise);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let failed = false;
  for (const [name, dir] of [["Benchwise", SITES.benchwise], ["LabTrack", SITES.labtrack]]) {
    const result = auditSite(dir);
    if (process.argv.includes("--json")) {
      console.log(JSON.stringify({ site: name, ...result }, null, 2));
    } else {
      const { targets, procedures, files } = result.checked;
      console.log(`${name}: audited ${targets} targets and ${procedures} procedures against ${files} source files.`);
      result.notes.forEach((note) => console.log(`note: ${note}`));
      result.problems.forEach((problem) => console.log(`PROBLEM: ${problem}`));
      console.log(result.problems.length ? `FAIL: ${result.problems.length} problem(s).` : `PASS: ${name}'s procedures.json matches its page.`);
    }
    failed = failed || result.problems.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
