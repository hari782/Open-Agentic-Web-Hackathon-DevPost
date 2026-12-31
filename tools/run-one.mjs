// Run specific test files (paths relative to the repo root) with Node's test runner.
// Usage: node tools/run-one.mjs tests/e2e/a11y.test.mjs [more files]
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./lib.mjs";

const files = process.argv.slice(2).map((file) => path.resolve(ROOT, file));
if (files.length === 0) {
  console.error("Usage: node tools/run-one.mjs <test file> [more files]");
  process.exit(2);
}
const result = spawnSync(process.execPath, ["--test", "--test-concurrency=1", ...files], { stdio: "inherit", cwd: ROOT });
process.exit(result.status ?? 1);
