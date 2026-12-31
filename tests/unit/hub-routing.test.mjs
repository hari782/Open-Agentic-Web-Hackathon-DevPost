import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HubSites } from "../../consortium-hub/js/hub-sites.js";
import { HubAsk } from "../../consortium-hub/js/hub-ask.js";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const BENCH = { origin: "http://127.0.0.1:8080", name: "Benchwise", status: "connected", known: true, canGuide: true, accepts: true, doc: read("benchwise/procedures.json"), procedures: [] };
const LAB = { origin: "http://[::1]:8082", name: "LabTrack", status: "connected", known: true, canGuide: true, accepts: true, doc: read("labtrack/procedures.json"), procedures: [] };

test("routing: it uses what each site PUBLISHES, so the Hub holds no list of what a site does", () => {
  const where = (question) => { const picked = HubSites.pick([BENCH, LAB], question); return picked.site?.name ?? (picked.ask ? "ask" : picked.nomatch ? "nomatch" : "?"); };
  assert.equal(where("How do I plan a run?"), "LabTrack");
  assert.equal(where("How can I get the experiment details?"), "Benchwise");
  assert.equal(where("How do I create a notebook?"), "Benchwise");
  assert.equal(where("how do I add a sample to the freezer inventory"), "LabTrack");
  assert.equal(where("How do we get EXP-0398 witnessed?"), "Benchwise");
  assert.equal(where("See what is in the freezer"), "LabTrack");
  assert.equal(where("show me the plates"), "Benchwise");
});

test("routing: the reason it picked a site is given, and a named site wins", () => {
  assert.match(HubSites.pick([BENCH, LAB], "How do I plan a run?").why, /LabTrack is the only connected site that publishes/);
  assert.equal(HubSites.pick([BENCH, LAB], "How do I plan a run in Benchwise?").site.name, "Benchwise", "the visitor named a site, so only that site is asked");
  assert.match(HubSites.pick([BENCH, LAB], "create something in LabTrack").why, /You named LabTrack/);
});

test("routing: asking 'in Benchwise' never offers LabTrack", () => {
  const named = HubSites.pick([BENCH, LAB], "How do I log a result in Benchwise?");
  assert.equal(named.site.name, "Benchwise");
  assert.equal(named.ask, undefined);
});

test("routing: when no connected site publishes a match, nobody is asked at all", () => {
  for (const question of ["make me a sandwich", "Export everything to Excel", "rename my notebook"]) {
    const picked = HubSites.pick([BENCH, LAB], question);
    assert.equal(picked.site, undefined, question);
    assert.equal(picked.nomatch?.length, 2, question);
  }
  const ask = new HubAsk({ connections: { sites: [BENCH, LAB] }, bridge: async () => assert.fail("nothing may be sent") });
  assert.match(ask.route("make me a sandwich").refuse, /nobody was asked and nothing was sent/);
});

test("routing: a site that is not connected, or does not accept this Hub, is never chosen", () => {
  const down = { ...LAB, status: "refused" };
  assert.equal(HubSites.pick([BENCH, down], "How do I plan a run?").nomatch?.length, 1, "only Benchwise is left, and it publishes nothing for this");
  const closed = { ...LAB, canGuide: false, accepts: false };
  const ask = new HubAsk({ connections: { sites: [closed] }, bridge: async () => assert.fail("nothing may be sent") });
  assert.match(ask.route("How do I plan a run?").refuse, /No connected site can answer questions from this Hub/);
  assert.match(ask.route("How do I plan a run in LabTrack?").refuse, /cannot answer questions from this Hub/, "naming the refusing site explains why");
});

test("routing: the ask box never offers a site that refuses this Hub, only the sites that can answer", () => {
  const stranger = { ...LAB, origin: "https://stranger.example", name: "Stranger Lab", canGuide: false, accepts: false };
  const ask = new HubAsk({ connections: { sites: [BENCH, LAB, stranger] }, bridge: async () => assert.fail("nothing may be sent") });
  const routed = ask.route("How do I plan a run?");
  assert.equal(routed.site?.name, "LabTrack", "LabTrack is the only candidate that publishes a match");
  assert.equal(routed.ask, undefined, "Stranger Lab is not offered as a choice");
  const twin = { ...LAB, origin: "https://twin.example", name: "LabTrack Two" };
  const both = new HubAsk({ connections: { sites: [BENCH, LAB, twin, stranger] }, bridge: async () => assert.fail("nothing may be sent") }).route("How do I plan a run?");
  assert.deepEqual(both.ask.map((one) => one.name), ["LabTrack", "LabTrack Two"], "the visitor chooses only among sites that can answer");
  assert.match(ask.route("How do I plan a run in Stranger Lab?").refuse, /Stranger Lab is connected, but it cannot answer questions from this Hub/);
});

test("routing: with several sites that fit, the visitor is asked, and only about those", () => {
  const twin = { ...LAB, origin: "https://twin.example", name: "LabTrack Two" };
  const picked = HubSites.pick([BENCH, LAB, twin], "How do I plan a run?");
  assert.deepEqual(picked.ask.map((one) => one.name), ["LabTrack", "LabTrack Two"]);
});

test("routing: a clearly stronger match wins without asking, a close call still asks", () => {
  const where = (question) => { const picked = HubSites.pick([BENCH, LAB], question); return picked.site?.name ?? (picked.ask ? "ask" : "nomatch"); };
  assert.equal(where("where do I record a new sample in the freezer?"), "LabTrack", "the question that used to ask 'which site?' for no good reason");
  assert.match(HubSites.pick([BENCH, LAB], "where do I record a new sample in the freezer?").why, /LabTrack is the clearly better match/);
  const twin = { ...LAB, origin: "https://twin.example", name: "LabTrack Two" };
  assert.ok(HubSites.pick([LAB, twin], "where do I record a new sample in the freezer?").ask, "two equal sites are still a choice for the visitor");
});

test("routing: an added site's own published words decide, with no change to the Hub's code", () => {
  const doc = { version: 1, site: "Cellar", targets: { nav_wine: { label: "Wine" } }, procedures: { open_bottle: { title: "Open a bottle", keywords: ["open bottle", "uncork wine"], steps: [{ target: "nav_wine", effect: "ui", persona: "any", say: "Open Wine." }] } }, unsupported: { terms: [] } };
  const cellar = { origin: "https://cellar.example", name: "Cellar", status: "connected", known: false, canGuide: true, accepts: true, doc, procedures: [] };
  assert.equal(HubSites.pick([BENCH, LAB, cellar], "How do I uncork wine?").site.name, "Cellar");
});
