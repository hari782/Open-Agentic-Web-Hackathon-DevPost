import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HubConnect } from "../../consortium-hub/js/hub-connect.js";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const HUB = "http://localhost:8081";
const GOOD = { brand: "Other", networks: [{ name: "o" }], actions: { bridge: "./bridge/action-bridge.html", agentTools: ["find_procedure"] } };
const DOC = read("labtrack/procedures.json");

/**
 * A fake fetch for the connect tests.
 *
 * :param files: {url: object}. Any other address answers 404.
 * :return: A fetch-like function.
 */
function serve(files) {
  return async (url) => (typeof files[url] === "object" ? { ok: true, status: 200, json: async () => files[url] } : { ok: false, status: 404, json: async () => ({}) });
}

test("connect: a site whose bridge does not list this Hub is shown as not accepting it, with no promise made", async () => {
  const files = { "https://s.example/agent-manifest.json": GOOD, "https://s.example/procedures.json": DOC, "https://s.example/bridge/bridge-callers.json": { callers: ["https://someone-else.example"] } };
  const result = await HubConnect.connect("https://s.example", serve(files), HUB);
  assert.equal(result.ok, true);
  assert.equal(result.site.accepts, false);
  assert.equal(result.site.canGuide, false, "it cannot answer this Hub, so it is not offered");
  assert.match(result.site.note, /does not list this Hub/);
});

test("connect: a site that lists the Hub, or '*', accepts it; one with no caller file is 'unknown', not a promise", async () => {
  const base = { "https://s.example/agent-manifest.json": GOOD, "https://s.example/procedures.json": DOC };
  assert.equal((await HubConnect.connect("https://s.example", serve({ ...base, "https://s.example/bridge/bridge-callers.json": { callers: [HUB] } }), HUB)).site.accepts, true);
  assert.equal((await HubConnect.connect("https://s.example", serve({ ...base, "https://s.example/bridge/bridge-callers.json": { callers: ["*"] } }), HUB)).site.accepts, true);
  const unknown = await HubConnect.connect("https://s.example", serve(base), HUB);
  assert.equal(unknown.site.accepts, null);
  assert.equal(unknown.site.canGuide, true, "it may still accept the Hub in code the Hub cannot see, and the ask will say");
});

test("connect: a hostile caller list (not a list, wrong types) never counts as accepting", async () => {
  const base = { "https://s.example/agent-manifest.json": GOOD, "https://s.example/procedures.json": DOC };
  for (const callers of ["*", { 0: HUB }, [1, null, {}], "everyone"]) {
    const result = await HubConnect.connect("https://s.example", serve({ ...base, "https://s.example/bridge/bridge-callers.json": { callers } }), HUB);
    assert.notEqual(result.site.accepts, true, JSON.stringify(callers));
  }
});

test("connect: a site with no bridge at all can never be asked", async () => {
  const plain = { brand: "Plain", networks: [{ name: "p" }] };
  const result = await HubConnect.connect("https://p.example", serve({ "https://p.example/agent-manifest.json": plain, "https://p.example/procedures.json": DOC }), HUB);
  assert.equal(result.site.canGuide, false);
  assert.equal(result.site.accepts, false);
});
