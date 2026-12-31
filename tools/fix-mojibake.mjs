// Repair files whose UTF-8 text was re-saved as Windows-1252 by a shell edit ("Â·" for "·").
// Usage: node tools/fix-mojibake.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { SITES } from "./lib.mjs";
import path from "node:path";

const FILES = [
  ...["view-experiment.js", "view-forms.js", "view-notebooks.js"].map((name) => path.join(SITES.benchwise, "js", name)),
  path.join(SITES.hub, "styles.css"),
  path.join(SITES.hub, "favicon.svg"),
];
const FIXES = [["Â·", "·"], ["ÂµM", "µM"], ["Â°C", "°C"], ["Âµ", "µ"], ["Â°", "°"], ["Â ", " "]];
for (const file of FILES) {
  let text = readFileSync(file, "utf8");
  const hadBom = text.charCodeAt(0) === 0xfeff;
  if (hadBom) {
    text = text.slice(1);
  }
  let changed = hadBom;
  for (const [bad, good] of FIXES) {
    if (text.includes(bad)) {
      text = text.split(bad).join(good);
      changed = true;
    }
  }
  if (changed) {
    writeFileSync(file, text, "utf8");
  }
  console.log(`${path.basename(file)}: ${changed ? "repaired" : "ok"}${hadBom ? " (BOM removed)" : ""}`);
}
