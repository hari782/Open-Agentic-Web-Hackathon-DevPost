// Clean-room test of tools/setup.mjs: copy only what a fresh checkout of the repo contains
// (no _reference folder, no node_modules) into a temp folder and run setup there.
// Usage: node tools/clean-setup-test.mjs <out-file>
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { ROOT } from "./lib.mjs";

const out = process.argv[2];
const lines = [];
const temp = mkdtempSync(path.join(os.tmpdir(), "handrail-clean-"));
try {
  cpSync(path.join(ROOT, "tools"), path.join(temp, "tools"), { recursive: true });
  cpSync(path.join(ROOT, "handrail.config.json"), path.join(temp, "handrail.config.json"));
  cpSync(path.join(ROOT, "official.pin.json"), path.join(temp, "official.pin.json"));
  lines.push(`fresh folder has _reference: ${existsSync(path.join(temp, "_reference"))}`);
  const first = spawnSync(process.execPath, [path.join(temp, "tools", "setup.mjs")], { encoding: "utf8", cwd: temp });
  lines.push(`first run exit ${first.status}`, first.stdout.trim(), first.stderr.trim());
  const head = spawnSync("git", ["-C", path.join(temp, "_reference", "agentic-web"), "rev-parse", "HEAD"], { encoding: "utf8" });
  const pin = JSON.parse(readFileSync(path.join(temp, "official.pin.json"), "utf8"));
  lines.push(`HEAD ${head.stdout.trim()}`, `pin  ${pin.commit}`, `match ${head.stdout.trim() === pin.commit}`);
  lines.push(`runtime present: ${existsSync(path.join(temp, "_reference", "agentic-web", "skills", "agentify-website", "runtime"))}`);
  const second = spawnSync(process.execPath, [path.join(temp, "tools", "setup.mjs")], { encoding: "utf8", cwd: temp });
  lines.push(`second run exit ${second.status}`, second.stdout.trim());
} finally {
  rmSync(temp, { recursive: true, force: true });
  lines.push("temp folder removed");
}
writeFileSync(out, `${lines.join("\n")}\nDONE\n`, "utf8");
