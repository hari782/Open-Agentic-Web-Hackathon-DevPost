// Runs the whole real-model suite several times, writing each run to its own file, so a flaky
// result shows up as a difference between runs. Usage: node --env-file=.env tools/run-llm-repeat.mjs <times> <out-prefix>
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.mjs";

const times = Number(process.argv[2] || 3);
const prefix = process.argv[3] || "llm-run";
for (let run = 1; run <= times; run += 1) {
  const result = spawnSync(process.execPath, [path.join(ROOT, "tools", "run-llm-tests.mjs")], { cwd: ROOT, encoding: "utf8", env: process.env, maxBuffer: 64 * 1024 * 1024 });
  writeFileSync(`${prefix}-${run}.txt`, `${result.stdout}${result.stderr}\nEXIT ${result.status}\n`, "utf8");
}
writeFileSync(`${prefix}-done.txt`, "done\n", "utf8");
