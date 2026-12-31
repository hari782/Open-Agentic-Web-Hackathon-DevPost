// Run one browser test file several times in a row and write a one-line result per run, so a
// flaky test can be told apart from a real regression.
// Usage: node tools/repeat-test.mjs <out-file> <test-file> [times]
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { ROOT } from "./lib.mjs";

const [out, file, times = "3"] = process.argv.slice(2);
const lines = [];
for (let run = 1; run <= Number(times); run += 1) {
  const result = spawnSync(process.execPath, ["--test", "--test-concurrency=1", file], { cwd: ROOT, encoding: "utf8" });
  const text = `${result.stdout || ""}${result.stderr || ""}`;
  const pass = text.match(/^ℹ pass (\d+)/m)?.[1];
  const fail = text.match(/^ℹ fail (\d+)/m)?.[1];
  const failed = [...text.matchAll(/^✖ (.+?) \(/gm)].map((match) => match[1]);
  lines.push(`run ${run}: exit ${result.status}, pass ${pass}, fail ${fail}${failed.length ? ` :: ${[...new Set(failed)].join(" | ")}` : ""}`);
}
writeFileSync(out, `${lines.join("\n")}\nDONE\n`, "utf8");
