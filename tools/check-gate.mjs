// Gate runner: serves a site folder, runs the OFFICIAL conformance check on it, and
// writes a report to docs/gate-reports/.
//
// Usage: node tools/check-gate.mjs [benchwise|hub|labtrack|both|all] [--url <https url>] [--files-only]
//
// Local runs use the checker's --local-site mode (it supports one site at a time, so the
// two sites are checked one after the other). For a deployed site pass --url.
// A real model request is made only when CONFORMANCE_OTARI_API_KEY (or another provider's
// CONFORMANCE_* variable) is set in your shell. Never put a key in this repo.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { CONFORMANCE, ROOT, SCRIPTS, SITES, findChrome, runNode } from "./lib.mjs";

const args = process.argv.slice(2);
const which = args.find((arg) => ["benchwise", "hub", "labtrack", "both", "all"].includes(arg)) || "all";
const urlIndex = args.indexOf("--url");
const remoteUrl = urlIndex >= 0 ? args[urlIndex + 1] : null;
const filesOnly = args.includes("--files-only");
const withHeaders = args.includes("--headers");
const chrome = findChrome();

/**
 * Start a server for a site folder and wait until it answers. With --headers it applies the
 * site's generated _headers (CORS and the page CSP), exactly what Cloudflare Pages will send.
 *
 * :param dir: The site folder.
 * :param port: The port.
 * :return: A handle with kill().
 */
async function serve(dir, port) {
  const child = withHeaders
    ? spawn(process.execPath, [path.join(ROOT, "tools", "serve-headers-cli.mjs"), dir, String(port), "127.0.0.1"], { stdio: "ignore" })
    : spawn(process.execPath, [path.join(SCRIPTS, "serve_site.mjs"), dir, "--port", String(port)], { stdio: "ignore" });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/agent-manifest.json`);
      if (response.ok) {
        return child;
      }
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  child.kill();
  throw new Error(`Server on ${port} did not start`);
}

/**
 * Check one site and return the report text and its result line.
 *
 * :param name: "benchwise" or "hub".
 * :param dir: The site folder.
 * :param port: The local port.
 * :return: {name, status, result, output}.
 */
async function checkOne(name, dir, port) {
  const checkArgs = [path.join(CONFORMANCE, "check_site.mjs")];
  let child = null;
  if (remoteUrl) {
    checkArgs.push(remoteUrl);
  } else {
    child = await serve(dir, port);
    checkArgs.push(`http://127.0.0.1:${port}/`, "--local-site");
  }
  if (filesOnly) {
    checkArgs.push("--files-only");
  }
  if (chrome) {
    checkArgs.push("--chrome", chrome);
  }
  const run = runNode(checkArgs[0], checkArgs.slice(1), { cwd: path.join(ROOT, "_reference", "agentic-web") });
  if (child) {
    child.kill();
  }
  const resultLine = (run.output.match(/^Result: .*$/m) || ["Result: (none)"])[0];
  return { name: name, status: run.status, result: resultLine, output: run.output };
}

const targets = [];
if (which === "benchwise" || which === "both" || which === "all") {
  targets.push(["benchwise", SITES.benchwise, 8080]);
}
if (which === "hub" || which === "both" || which === "all") {
  targets.push(["hub", SITES.hub, 8081]);
}
if (which === "labtrack" || which === "all") {
  targets.push(["labtrack", SITES.labtrack, 8082]);
}

const results = [];
for (const [name, dir, port] of targets) {
  console.log(`Checking ${name} ...`);
  results.push(await checkOne(name, dir, port));
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const lines = [
  `# Gate report ${stamp}`,
  "",
  `Platform: ${process.platform} (the checker's README says Windows is untested; re-run on Linux/WSL or CI for a confirmation)`,
  `Chrome: ${chrome || "not found"}`,
  `Mode: ${remoteUrl ? `remote ${remoteUrl}` : "local (--local-site)"}${filesOnly ? ", files only" : ""}${withHeaders ? ", served WITH the generated _headers (page CSP + CORS)" : ""}`,
  `Real model request: ${process.env.CONFORMANCE_OTARI_API_KEY || process.env.CONFORMANCE_GROQ_API_KEY || process.env.CONFORMANCE_GEMINI_API_KEY || process.env.CONFORMANCE_OPENAI_API_KEY ? "a provider key was set" : "skipped (no CONFORMANCE_* key set)"}`,
  "",
  "| Site | Result |",
  "|---|---|",
  ...results.map((entry) => `| ${entry.name} | ${entry.result} |`),
  "",
];
for (const entry of results) {
  lines.push(`## ${entry.name}`, "", "```text", entry.output.trim(), "```", "");
}
const dir = path.join(ROOT, "docs", "gate-reports");
mkdirSync(dir, { recursive: true });
const file = path.join(dir, `gate-${stamp}.md`);
writeFileSync(file, lines.join("\n"));
console.log(results.map((entry) => `${entry.name}: ${entry.result}`).join("\n"));
console.log(`Report: ${file}`);
process.exit(results.every((entry) => entry.status === 0) ? 0 : 1);
