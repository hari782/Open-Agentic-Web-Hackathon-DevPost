import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HubConnect } from "../../consortium-hub/js/hub-connect.js";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));

/**
 * A fake fetch that serves a map of address to JSON (or to a status number, or to a thrown error).
 *
 * :param files: {url: object | number | "throw" | "hang"}.
 * :return: A fetch-like function.
 */
function serve(files) {
  return async (url, options = {}) => {
    const value = files[url];
    if (value === "throw") {
      throw new TypeError("Failed to fetch");
    }
    if (value === "hang") {
      return new Promise((resolve, reject) => options.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    }
    if (typeof value === "number") {
      return { ok: false, status: value, json: async () => ({}) };
    }
    return value === undefined ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, status: 200, json: async () => value };
  };
}

const LAB = "http://[::1]:8082";

test("connect: a real HANDRAIL site is described from its two published files, and can guide", async () => {
  const fetchImpl = serve({ [`${LAB}/agent-manifest.json`]: read("labtrack/agent-manifest.json"), [`${LAB}/procedures.json`]: read("labtrack/procedures.json") });
  const result = await HubConnect.connect(LAB, fetchImpl);
  assert.equal(result.ok, true);
  assert.equal(result.site.name, "LabTrack");
  assert.equal(result.site.canGuide, true);
  assert.ok(result.site.procedures.some((one) => one.id === "plan_run" && one.steps === 6));
  assert.deepEqual(result.site.shares.sort(), ["create_project", "find_procedure", "get_state", "show_step"]);
});

test("connect: a site with no manifest is refused, with a reason that names the problem", async () => {
  const result = await HubConnect.connect("https://nowhere.example", serve({}));
  assert.equal(result.ok, false);
  assert.match(result.reason, /agent-manifest\.json/);
});

test("connect: a site that is down, or blocks other sites from reading it, is refused, not hung on", async () => {
  const down = await HubConnect.connect("https://down.example", serve({ "https://down.example/agent-manifest.json": "throw" }));
  assert.equal(down.ok, false);
  assert.match(down.reason, /could not be reached/);
});

test("connect: a site that never answers is given up on after the time limit", async () => {
  const saved = HubConnect.TIMEOUT_MS;
  HubConnect.TIMEOUT_MS = 40;
  try {
    const result = await HubConnect.connect("https://slow.example", serve({ "https://slow.example/agent-manifest.json": "hang" }));
    assert.equal(result.ok, false);
    assert.match(result.reason, /did not answer in time/);
  } finally {
    HubConnect.TIMEOUT_MS = saved;
  }
});

test("connect: an agent site with no procedures is connected, and the Hub says it cannot give step help", async () => {
  const manifest = { brand: "Plain Agent", networks: [{ name: "plain" }] };
  const result = await HubConnect.connect("https://plain.example", serve({ "https://plain.example/agent-manifest.json": manifest }));
  assert.equal(result.ok, true);
  assert.equal(result.site.canGuide, false);
  assert.match(result.site.note, /procedures\.json/);
});

test("connect: a procedures.json that is not valid is never used", async () => {
  const manifest = { brand: "Broken", networks: [{ name: "b" }], actions: { bridge: "./bridge/action-bridge.html" } };
  const result = await HubConnect.connect("https://broken.example", serve({ "https://broken.example/agent-manifest.json": manifest, "https://broken.example/procedures.json": { version: 1, targets: {}, procedures: {} } }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.site.procedures, []);
  assert.equal(result.site.canGuide, false);
  assert.match(result.site.note, /not valid/);
});

test("connect: it asks for the two public files only, without credentials, and never follows a redirect", async () => {
  const asked = [];
  const spy = async (url, options) => {
    asked.push({ url, credentials: options.credentials, redirect: options.redirect });
    return { ok: false, status: 404, json: async () => ({}) };
  };
  await HubConnect.connect("https://x.example", spy);
  assert.deepEqual(asked.map((one) => one.url), ["https://x.example/agent-manifest.json"]);
  assert.equal(asked[0].credentials, "omit");
  assert.equal(asked[0].redirect, "error");
});

test("connect: text a hostile site publishes is shortened, never trusted to be short", async () => {
  const manifest = { brand: "B".repeat(400), networks: [{ name: "n" }], actions: { bridge: "./b", agentTools: Array.from({ length: 80 }, (_, n) => `tool_${n}`) } };
  const procedures = { version: 1, site: "x", targets: { nav_thing: { label: "Target" } }, procedures: { do_thing: { title: "T".repeat(400), keywords: ["k"], steps: [{ target: "nav_thing", effect: "ui", persona: "any", say: "Do the thing." }] } } };
  const result = await HubConnect.connect("https://big.example", serve({ "https://big.example/agent-manifest.json": manifest, "https://big.example/procedures.json": procedures }));
  assert.equal(result.site.name.length, 40);
  assert.equal(result.site.procedures[0].title.length, 80);
  assert.ok(result.site.shares.length <= 20);
});
