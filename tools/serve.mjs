// Serve all three sites locally WITH their generated _headers (CORS and the page CSP), which is
// exactly what Cloudflare Pages sends. The skill's plain server adds CORS only to the files a
// manifest names, so the Hub could not read a partner's procedures.json from it.
// Benchwise on 127.0.0.1:8080, the Hub on localhost:8081 and LabTrack on [::1]:8082. Three
// different host names, as the linking guide requires, so the runtime's key cookie does not
// cross sites.
//
// Usage: node tools/serve.mjs [benchwise|hub|labtrack|both|all]   (default: all)
import { spawn } from "node:child_process";
import path from "node:path";
import { ROOT, SITES } from "./lib.mjs";

const which = process.argv[2] || "all";
const server = path.join(ROOT, "tools", "serve-headers-cli.mjs");
const children = [];
const wants = (name) => which === "all" || which === name || (which === "both" && name !== "labtrack");
const run = (dir, port, host, label) => {
  console.log(`serving ${label}`);
  children.push(spawn(process.execPath, [server, dir, String(port), host], { stdio: "inherit" }));
};

if (wants("benchwise")) {
  run(SITES.benchwise, 8080, "127.0.0.1", "Benchwise at http://127.0.0.1:8080/");
}
if (wants("hub")) {
  run(SITES.hub, 8081, "localhost", "the Hub at http://localhost:8081/");
}
if (wants("labtrack")) {
  run(SITES.labtrack, 8082, "::1", "LabTrack at http://[::1]:8082/");
}
process.on("SIGINT", () => {
  for (const child of children) {
    child.kill();
  }
  process.exit(0);
});
