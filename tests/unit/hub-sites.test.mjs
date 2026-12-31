import test from "node:test";
import assert from "node:assert/strict";
import { HubSites } from "../../consortium-hub/js/hub-sites.js";

const SELF = "http://localhost:8081";

test("sites: a plain https address becomes one clean origin", () => {
  assert.deepEqual(HubSites.parse("https://labtrack.example/", SELF), { ok: true, origin: "https://labtrack.example", local: false });
  assert.equal(HubSites.parse("labtrack.example", SELF).origin, "https://labtrack.example", "no scheme means https");
  assert.equal(HubSites.parse("  https://labtrack.example  ", SELF).ok, true, "spaces are trimmed");
});

test("sites: a site on this computer may use http, and only a site on this computer", () => {
  assert.equal(HubSites.parse("localhost:8082", SELF).origin, "http://localhost:8082");
  assert.equal(HubSites.parse("127.0.0.1:8080", SELF).origin, "http://127.0.0.1:8080");
  assert.equal(HubSites.parse("http://127.0.0.1:8080", SELF).local, true);
  assert.equal(HubSites.parse("http://evil.example", SELF).ok, false, "plain http to a real site is refused");
});

test("sites: hostile and malformed addresses are refused with a reason", () => {
  for (const text of ["", "   ", "javascript:alert(1)", "data:text/html,<b>x</b>", "file:///etc/passwd", "ftp://x.example", "https://user:pass@x.example", "https://x.example/?a=1", "https://x.example/#handrail=a", "not a url at all", "https://", `https://${"a".repeat(300)}.example`]) {
    const result = HubSites.parse(text, SELF);
    assert.equal(result.ok, false, JSON.stringify(text));
    assert.ok(result.reason.length > 8, `a reason is given for ${JSON.stringify(text)}`);
  }
});

test("sites: the Hub itself can never be added as a partner", () => {
  assert.equal(HubSites.parse("http://localhost:8081", SELF).ok, false);
  assert.equal(HubSites.parse("http://localhost:8081/", SELF).ok, false);
});

test("sites: only what a site chose to publish is read, and a non-agent site is refused", () => {
  assert.equal(HubSites.describe("https://x.example", null).ok, false);
  assert.equal(HubSites.describe("https://x.example", []).ok, false);
  assert.equal(HubSites.describe("https://x.example", { networks: [] }).ok, false);
  const good = HubSites.describe("https://x.example", { brand: "LabTrack", networks: [{ name: "labtrack" }], actions: { bridge: "./bridge/action-bridge.html", agentTools: ["get_state"] } });
  assert.deepEqual(good, { ok: true, name: "LabTrack", networks: ["labtrack"], hasBridge: true, publishes: ["get_state"] });
  const bare = HubSites.describe("https://x.example", { networks: [{ name: "n" }] });
  assert.equal(bare.name, "x.example", "no brand means the host name");
  assert.equal(bare.hasBridge, false);
});

test("sites: a site's own text can never be longer than the Hub is willing to show", () => {
  const long = HubSites.describe("https://x.example", { brand: "B".repeat(500), networks: [{ name: "n".repeat(500) }] });
  assert.equal(long.name.length, 40);
  assert.equal(long.networks[0].length, 40);
});

test("sites: no duplicates, and a ceiling on how many", () => {
  const one = { origin: "https://a.example", name: "A" };
  const first = HubSites.add([], one);
  assert.equal(first.ok, true);
  assert.equal(HubSites.add(first.sites, one).ok, false);
  let list = [];
  for (let n = 0; n < HubSites.MAX_SITES; n += 1) {
    list = HubSites.add(list, { origin: `https://s${n}.example`, name: `S${n}` }).sites;
  }
  assert.equal(HubSites.add(list, { origin: "https://more.example", name: "More" }).ok, false);
});

test("sites: with one connected site it is used, with several the visitor is asked, unless the question names one", () => {
  const a = { origin: "https://a.example", name: "Benchwise", status: "connected" };
  const b = { origin: "https://b.example", name: "LabTrack", status: "connected" };
  const down = { origin: "https://c.example", name: "Offline", status: "refused" };
  assert.deepEqual(HubSites.pick([], "x"), { none: true });
  assert.deepEqual(HubSites.pick([down], "x"), { none: true }, "a refused site is never used");
  assert.equal(HubSites.pick([a, down], "how do I create a notebook").site.name, "Benchwise");
  assert.equal(HubSites.pick([a, b], "how do I create a notebook").ask.length, 2, "two sites that publish nothing to match on: ask which");
  assert.equal(HubSites.pick([a, b], "create a notebook in LabTrack").site.name, "LabTrack", "the question names one");
  assert.equal(HubSites.pick([a, b], "compare Benchwise and LabTrack").ask.length, 2, "naming both is still ambiguous");
  const guide = { origin: "https://g.example", name: "Benchwise Guide", status: "connected" };
  assert.equal(HubSites.pick([guide, b], "how do I do this in Benchwise").site.name, "Benchwise Guide", "a first word is enough");
  assert.equal(HubSites.pick([a, b], "how do I use lab tracking").ask.length, 2, "part of a word is not a name");
  assert.equal(HubSites.pick([a, b], "x", "https://b.example").site.name, "LabTrack", "the visitor's pick wins");
  assert.equal(HubSites.pick([a, b], "x", "https://nope.example").ask.length, 2, "a pick that is not connected is ignored");
});
