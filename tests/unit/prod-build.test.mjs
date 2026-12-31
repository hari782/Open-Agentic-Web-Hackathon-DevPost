import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, cpSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ROOT, SCRIPTS, runNode } from "../../tools/lib.mjs";
import { headersFor } from "../../tools/headers.mjs";
import { pageCsp } from "../../tools/csp.mjs";

const PROD = { benchwise: "https://handrail-benchwise.pages.dev", hub: "https://handrail-hub.pages.dev", labtrack: "https://handrail-labtrack.pages.dev" };

/**
 * Copy a site to a scratch folder so a production build never touches the working tree.
 *
 * :param name: "benchwise", "consortium-hub" or "labtrack".
 * :return: The scratch folder.
 */
function scratch(name) {
  const dir = mkdtempSync(path.join(tmpdir(), `handrail-${name}-`));
  cpSync(path.join(ROOT, name), dir, { recursive: true });
  return dir;
}

/**
 * Render a template the way tools/build.mjs does, for a given environment.
 *
 * :param text: The template text.
 * :param urls: {benchwise, hub, labtrack}.
 * :return: The rendered text.
 */
function render(text, urls) {
  return text.replaceAll("{{BENCHWISE_ORIGIN}}", urls.benchwise).replaceAll("{{HUB_ORIGIN}}", urls.hub).replaceAll("{{LABTRACK_ORIGIN}}", urls.labtrack);
}

test("prod: the Hub's manifest and network point at the production Benchwise and LabTrack, over https", () => {
  const manifest = JSON.parse(render(readFileSync(path.join(ROOT, "consortium-hub", "agent-manifest.json.tpl"), "utf8"), PROD));
  assert.deepEqual(manifest.allowed_peers, [PROD.benchwise, PROD.labtrack]);
  assert.ok(manifest.allowed_peers.every((origin) => /^https:/.test(origin)));
  const hocon = render(readFileSync(path.join(ROOT, "consortium-hub", "consortium_hub.hocon.tpl"), "utf8"), PROD);
  assert.ok(hocon.includes(`"${PROD.benchwise}/benchwise"`));
  assert.ok(hocon.includes(`"${PROD.labtrack}/labtrack"`));
  assert.ok(!hocon.includes("{{"));
  const partners = JSON.parse(render(readFileSync(path.join(ROOT, "consortium-hub", "partners.json.tpl"), "utf8"), PROD));
  assert.deepEqual(partners.partners.map((one) => one.origin), [PROD.benchwise, PROD.labtrack]);
});

test("prod: each partner's bridge allows only the production Hub, never a wildcard", () => {
  for (const site of ["benchwise", "labtrack"]) {
    const callers = JSON.parse(render(readFileSync(path.join(ROOT, site, "bridge", "bridge-callers.json.tpl"), "utf8"), PROD));
    assert.deepEqual(callers.callers, [PROD.hub], site);
  }
});

test("prod: every site's headers carry the CSP and CORS, and a production CSP never allows the bare http: scheme", () => {
  const sites = [headersFor("benchwise", "benchwise", PROD), headersFor("hub", "consortium_hub", PROD), headersFor("labtrack", "labtrack", PROD)];
  for (const text of sites) {
    assert.match(text, /Content-Security-Policy: default-src 'self'/);
    assert.match(text, /Access-Control-Allow-Origin: \*/);
    assert.doesNotMatch(text, /script-src[^\n;]*'unsafe-(inline|eval)'/);
    assert.doesNotMatch(text, /[; ]http:(?![/])/, "no bare http: scheme in a production policy");
    assert.doesNotMatch(text, /\[::1\]/, "an IPv6 literal is not a valid CSP source in Chrome, so it is never written");
    assert.match(text, /connect-src 'self' https: http:\/\/localhost:\* http:\/\/127\.0\.0\.1:\*;/, "a visitor's local model server (Ollama, llamafile, LM Studio) is reachable");
  }
  assert.match(pageCsp("hub", PROD), /frame-src 'self' https: http:\/\/localhost:\* http:\/\/127\.0\.0\.1:\*;/, "the Hub may frame an https or local partner's bridge, and nothing else");
  assert.match(pageCsp("benchwise", PROD), /frame-src 'self';/);
  assert.match(pageCsp("labtrack", PROD), /frame-src 'self';/);
  const local = { benchwise: "http://127.0.0.1:8080", hub: "http://localhost:8081", labtrack: "http://[::1]:8082" };
  assert.match(pageCsp("hub", local), /connect-src 'self' https: http:\/\/localhost:\* http:\/\/127\.0\.0\.1:\* http:;/, "a local build also allows plain http, which Chrome needs for [::1]");
});

test("prod: the production build of the Hub passes the official build check", () => {
  const dir = scratch("consortium-hub");
  try {
    for (const [tpl, out] of [["consortium_hub.hocon.tpl", "consortium_hub.hocon"], ["agent-manifest.json.tpl", "agent-manifest.json"]]) {
      writeFileSync(path.join(dir, out), render(readFileSync(path.join(dir, tpl), "utf8"), PROD));
    }
    const first = runNode(path.join(SCRIPTS, "build_network.mjs"), [path.join(dir, "consortium_hub.hocon"), "--manifest", path.join(dir, "agent-manifest.json"), "--runtime", path.join(dir, "runtime")]);
    assert.equal(first.status, 0, first.output);
    const check = runNode(path.join(SCRIPTS, "build_network.mjs"), [path.join(dir, "consortium_hub.hocon"), "--manifest", path.join(dir, "agent-manifest.json"), "--runtime", path.join(dir, "runtime"), "--check"]);
    assert.equal(check.status, 0, check.output);
    assert.doesNotMatch(check.output, /^WARNING/m);
    assert.match(first.output, new RegExp(`${PROD.benchwise.replace(/\./g, "\\.")}/benchwise`));
    assert.match(first.output, new RegExp(`${PROD.labtrack.replace(/\./g, "\\.")}/labtrack`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("prod: the production builds of Benchwise and LabTrack pass the official build check", () => {
  for (const [name, network] of [["benchwise", "benchwise"], ["labtrack", "labtrack"]]) {
    const dir = scratch(name);
    try {
      writeFileSync(path.join(dir, "bridge", "bridge-callers.json"), render(readFileSync(path.join(dir, "bridge", "bridge-callers.json.tpl"), "utf8"), PROD));
      const args = [path.join(dir, `${network}.hocon`), "--manifest", path.join(dir, "agent-manifest.json"), "--runtime", path.join(dir, "runtime")];
      const first = runNode(path.join(SCRIPTS, "build_network.mjs"), args);
      assert.equal(first.status, 0, `${name}: ${first.output}`);
      const check = runNode(path.join(SCRIPTS, "build_network.mjs"), [...args, "--check"]);
      assert.equal(check.status, 0, `${name}: ${check.output}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("prod: nothing generated for deployment contains a localhost address after a prod render", () => {
  const files = ["consortium-hub/agent-manifest.json.tpl", "consortium-hub/consortium_hub.hocon.tpl", "consortium-hub/partners.json.tpl", "benchwise/bridge/bridge-callers.json.tpl", "labtrack/bridge/bridge-callers.json.tpl"];
  for (const file of files) {
    const text = render(readFileSync(path.join(ROOT, file), "utf8"), PROD);
    assert.doesNotMatch(text, /localhost|127\.0\.0\.1|\[::1\]/, file);
  }
  assert.ok(existsSync(path.join(ROOT, "docs", "DEPLOY.md")));
});
