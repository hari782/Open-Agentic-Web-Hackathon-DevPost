// Run a command and write its combined output to a UTF-8 file, then a DONE line.
// Usage: node tools/to-file.mjs <outfile> <script> [args...]
// The terminal tool sometimes cannot capture output, so results are read from a file.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const [out, script, ...args] = process.argv.slice(2);
const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const text = `${result.stdout || ""}${result.stderr || ""}\nEXIT ${result.status}\nDONE\n`;
writeFileSync(out, text, "utf8");
