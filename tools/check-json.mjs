import { readFileSync } from "node:fs";
const p = JSON.parse(readFileSync(new URL("../benchwise/procedures.json", import.meta.url), "utf8"));
console.log("procedures:", Object.keys(p.procedures).join(", "));
console.log("targets:", Object.keys(p.targets).length, "intents:", Object.keys(p.intents).join(", "));
