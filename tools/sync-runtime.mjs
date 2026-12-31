// Copy the official browser runtime into each site, unchanged, and copy the shared
// HANDRAIL library files the Hub reuses. The skill says: never edit runtime/ in a site.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { SITES, SKILL_RUNTIME } from "./lib.mjs";

if (!existsSync(SKILL_RUNTIME)) {
  console.error("Official runtime not found. Run: node tools/setup.mjs");
  process.exit(1);
}

for (const [name, dir] of Object.entries(SITES)) {
  const target = path.join(dir, "runtime");
  mkdirSync(dir, { recursive: true });
  rmSync(target, { recursive: true, force: true });
  cpSync(SKILL_RUNTIME, target, { recursive: true });
  console.log(`runtime copied into ${name}`);
}

// The Hub reuses these pure library modules unchanged: HANDRAIL is a library, not a
// Benchwise-only feature.
const SHARED = ["schema.js", "links.js", "search.js"];
const hubLib = path.join(SITES.hub, "handrail");
mkdirSync(hubLib, { recursive: true });
const copied = [];
for (const file of SHARED) {
  const source = path.join(SITES.benchwise, "handrail", file);
  if (existsSync(source)) {
    cpSync(source, path.join(hubLib, file));
    copied.push(file);
  }
}
console.log(`shared library files copied into hub: ${copied.join(", ") || "none yet (they are written in Phase 4)"}`);

// LabTrack is a SECOND site that uses the whole guide library, to show it is a library and not
// a Benchwise feature. It gets the same files, byte for byte. A test checks they never drift.
const labLib = path.join(SITES.labtrack, "handrail");
rmSync(labLib, { recursive: true, force: true });
cpSync(path.join(SITES.benchwise, "handrail"), labLib, { recursive: true });
// The Benchwise-only parts stay out: plans, planners, the scripted tour and Worn Paths need a
// page object that Benchwise has, and LabTrack does not claim them.
for (const file of ["plan.js", "plan-card.js", "planners.js", "runner.js", "tour.js", "tour-script.js", "worn-paths.js", "worn-view.js", "path-store.js", "paths.js", "shortcut.js"]) {
  rmSync(path.join(labLib, file), { force: true });
}
console.log("guide library copied into labtrack (without the Benchwise-only plan, tour and Worn Paths files)");

mkdirSync(path.join(SITES.labtrack, "runtime"), { recursive: true });

// The Hub and LabTrack share Benchwise's visual effects only where they want them. LabTrack has
// its own look, so it gets none. The Hub keeps Benchwise's aurora, particles and tilt.
mkdirSync(path.join(SITES.hub, "fx"), { recursive: true });
cpSync(path.join(SITES.benchwise, "fx", "fx.js"), path.join(SITES.hub, "fx", "fx.js"));
cpSync(path.join(SITES.benchwise, "fx.css"), path.join(SITES.hub, "fx.css"));
console.log("visual effects copied into hub: fx/fx.js, fx.css");
