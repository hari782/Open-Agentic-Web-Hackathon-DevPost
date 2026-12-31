// Build both sites: render the per-environment templates, then HOCON -> .network.json, the
// discovery files and the action bridge, then write each site's _headers file.
//
// Templates: any file named <name>.tpl next to its output is rendered to <name>, replacing
//   {{BENCHWISE_ORIGIN}} and {{HUB_ORIGIN}} with the origins for the chosen environment
//   (handrail.config.json). Generated outputs carry a header and must not be hand-edited.
//
// Usage: node tools/build.mjs [--env local|prod] [--check]
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { SCRIPTS, SITES, origins, runNode } from "./lib.mjs";
import { headersFor } from "./headers.mjs";

const args = process.argv.slice(2);
const envIndex = args.indexOf("--env");
const env = envIndex >= 0 ? args[envIndex + 1] : "local";
const check = args.includes("--check");
const urls = origins(env);

const NETWORKS = [
  { key: "benchwise", dir: SITES.benchwise, network: "benchwise" },
  { key: "hub", dir: SITES.hub, network: "consortium_hub" },
  { key: "labtrack", dir: SITES.labtrack, network: "labtrack" },
];

/**
 * The templates each site renders, as [template, output].
 */
const TEMPLATES = {
  benchwise: [["agent-manifest.json.tpl", "agent-manifest.json"], ["bridge/bridge-callers.json.tpl", "bridge/bridge-callers.json"]],
  hub: [["consortium_hub.hocon.tpl", "consortium_hub.hocon"], ["agent-manifest.json.tpl", "agent-manifest.json"], ["partners.json.tpl", "partners.json"]],
  labtrack: [["bridge/bridge-callers.json.tpl", "bridge/bridge-callers.json"]],
};

/**
 * Render one template file.
 *
 * :param dir: The site folder.
 * :param template: The template path, relative to the site.
 * :param output: The output path, relative to the site.
 * :return: True when a file was written.
 */
function render(dir, template, output) {
  const source = path.join(dir, template);
  if (!existsSync(source)) {
    return false;
  }
  const text = readFileSync(source, "utf8")
    .replaceAll("{{BENCHWISE_ORIGIN}}", urls.benchwise)
    .replaceAll("{{HUB_ORIGIN}}", urls.hub)
    .replaceAll("{{LABTRACK_ORIGIN}}", urls.labtrack);
  if (text.includes("{{")) {
    throw new Error(`${template} has an unreplaced placeholder`);
  }
  mkdirSync(path.dirname(path.join(dir, output)), { recursive: true });
  writeFileSync(path.join(dir, output), text, "utf8");
  return true;
}

let failed = false;
for (const site of NETWORKS) {
  const rendered = (TEMPLATES[site.key] || []).filter(([template, output]) => render(site.dir, template, output)).map(([, output]) => output);
  if (rendered.length) {
    console.log(`rendered for ${site.key} (${env}): ${rendered.join(", ")}`);
  }
  if (!existsSync(path.join(site.dir, `${site.network}.hocon`))) {
    console.log(`skip ${site.key}: no ${site.network}.hocon yet`);
    continue;
  }
  mkdirSync(path.join(site.dir, "bridge"), { recursive: true });
  const buildArgs = [
    path.join(site.dir, `${site.network}.hocon`),
    "--manifest", path.join(site.dir, "agent-manifest.json"),
    "--runtime", path.join(site.dir, "runtime"),
  ];
  if (check) {
    buildArgs.push("--check");
  }
  const result = runNode(path.join(SCRIPTS, "build_network.mjs"), buildArgs);
  console.log(`--- ${site.key} (${env}${check ? ", check" : ""}) exit ${result.status}`);
  console.log(result.output.trim());
  if (result.status !== 0) {
    failed = true;
  }
  writeFileSync(path.join(site.dir, "_headers"), headersFor(site.key, site.network, urls));
}
console.log(failed ? "BUILD FAILED" : "BUILD OK");
process.exit(failed ? 1 : 0);
