// Shared paths and helpers for the HANDRAIL tooling scripts.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OFFICIAL = path.join(ROOT, "_reference", "agentic-web");
export const SKILL = path.join(OFFICIAL, "skills", "agentify-website");
export const SKILL_RUNTIME = path.join(SKILL, "runtime");
export const SCRIPTS = path.join(SKILL, "scripts");
export const CONFORMANCE = path.join(OFFICIAL, "conformance");
export const SITES = {
  benchwise: path.join(ROOT, "benchwise"),
  hub: path.join(ROOT, "consortium-hub"),
  labtrack: path.join(ROOT, "labtrack"),
};

/**
 * Read handrail.config.json and return the origins for one environment.
 *
 * :param env: "local" or "prod".
 * :return: {benchwise, hub, labtrack} origins without a trailing slash.
 */
export function origins(env) {
  const config = JSON.parse(readFileSync(path.join(ROOT, "handrail.config.json"), "utf8"));
  if (!config[env]) {
    throw new Error(`Unknown environment "${env}". Use local or prod.`);
  }
  const clean = (value) => String(value).replace(/\/+$/, "");
  return {
    benchwise: clean(config[env].benchwise),
    hub: clean(config[env].hub),
    labtrack: clean(config[env].labtrack),
  };
}

/**
 * Find a Chrome or Chromium to drive the conformance page check and the E2E tests.
 *
 * :return: The executable path, or null.
 */
export function findChrome() {
  const candidates = [
    process.env.CHROME,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  return candidates.find((candidate) => candidate && existsSync(candidate)) || null;
}

/**
 * Run a Node script synchronously and capture its output.
 *
 * :param script: Absolute path of the script.
 * :param args: Arguments after the script.
 * :param options: Extra spawnSync options (cwd, env).
 * :return: {status, output}.
 */
export function runNode(script, args = [], options = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
  return {
    status: result.status,
    output: `${result.stdout || ""}${result.stderr || ""}`,
  };
}
