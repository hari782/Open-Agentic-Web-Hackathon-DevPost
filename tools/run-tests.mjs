// Run every *.test.mjs file in tests/<suite>/ with Node's built-in test runner, ONE FILE AT A
// TIME, each with its own time limit.
//
// Why one at a time: the cross-site and CSP tests use fixed ports, so files must never overlap.
// Why a time limit: a file that hangs (a browser that never closes, a server that never
// answers) must FAIL and be named, not freeze the whole run for ever. The whole process tree is
// killed on a timeout, so no stray server keeps a port.
//
// Usage: node tools/run-tests.mjs <unit|e2e> [--limit=seconds]
import { readdirSync } from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { ROOT } from "./lib.mjs";

const suite = process.argv[2] || "unit";
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const LIMIT_MS = (limitArg ? Number(limitArg.split("=")[1]) : suite === "e2e" ? 240 : 400) * 1000;
const dir = path.join(ROOT, "tests", suite);
const files = readdirSync(dir).filter((name) => name.endsWith(".test.mjs")).sort().map((name) => path.join(dir, name));
if (files.length === 0) {
  console.error(`No test files in ${dir}`);
  process.exit(1);
}

/**
 * Kill a process and everything it started.
 *
 * :param pid: The process id.
 */
function killTree(pid) {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      try { process.kill(pid, "SIGKILL"); } catch { /* already gone */ }
    }
  }
}

/**
 * Run one test file and wait for it.
 *
 * :param file: The test file.
 * :return: {file, tests, pass, fail, timedOut, code}.
 */
function runFile(file) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", "--test-concurrency=1", file], { cwd: ROOT, detached: process.platform !== "win32" });
    let text = "";
    let timedOut = false;
    const take = (chunk) => {
      text += chunk.toString();
      process.stdout.write(chunk);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
    }, LIMIT_MS);
    child.on("close", (code) => {
      clearTimeout(timer);
      const count = (name) => Number((text.match(new RegExp(`^.\\s${name}\\s(\\d+)`, "m")) || [0, 0])[1]);
      resolve({ file: path.basename(file), tests: count("tests"), pass: count("pass"), fail: count("fail"), timedOut, code });
    });
  });
}

const results = [];
for (const file of files) {
  results.push(await runFile(file));
}
const total = (key) => results.reduce((sum, one) => sum + one[key], 0);
const bad = results.filter((one) => one.timedOut || one.code !== 0 || one.fail > 0 || one.tests === 0);
console.log(`\n=== ${suite}: ${results.length} files ===`);
for (const one of results) {
  console.log(`${one.timedOut ? "TIMEOUT" : one.code === 0 && one.fail === 0 ? "ok     " : "FAILED "} ${one.file}  tests ${one.tests}, pass ${one.pass}, fail ${one.fail}`);
}
console.log(`TOTAL tests ${total("tests")} pass ${total("pass")} fail ${total("fail")} timeouts ${results.filter((one) => one.timedOut).length}`);
process.exit(bad.length ? 1 : 0);
