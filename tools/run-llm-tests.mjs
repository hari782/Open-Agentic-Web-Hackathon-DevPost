// Runs the real-model tests, one file at a time, with the local test model's settings read from
// .env. Kept out of `npm test` because it costs money and varies a little from run to run.
// Usage: node --env-file=.env tools/run-llm-tests.mjs [file-name-fragment]
import { readdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./lib.mjs";

const only = process.argv[2] || "";
const dir = path.join(ROOT, "tests", "llm");
const files = readdirSync(dir).filter((name) => name.endsWith(".test.mjs") && name.includes(only)).sort().map((name) => path.join(dir, name));
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--test", "--test-concurrency=1", "--test-timeout=240000", file], { cwd: ROOT, stdio: "inherit", env: process.env });
  failed += result.status === 0 ? 0 : 1;
}
console.log(`\nreal-model test files run: ${files.length}, failed: ${failed}`);
process.exit(failed ? 1 : 0);
