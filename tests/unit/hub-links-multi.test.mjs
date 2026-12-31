import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { LinkGuard } from "../../consortium-hub/js/link-guard.js";
import { HubRegistry } from "../../consortium-hub/js/hub-registry.js";

const BENCH = "http://127.0.0.1:8080";
const LAB = "http://[::1]:8082";
const EVIL = "https://evil.example";

/**
 * A chat holding a reply, guarded for the given connected sites.
 *
 * :param html: The reply's HTML.
 * :param trusted: {origin: name} the guard trusts right now (a function, so it can change).
 * :return: {root, guard}.
 */
function chat(html, trusted) {
  const dom = new JSDOM(`<div id="ns-msgs">${html}</div>`);
  const root = dom.window.document.querySelector("#ns-msgs");
  return { root, guard: new LinkGuard(() => trusted(), dom.window.document) };
}

test("several sites: a link to each connected site becomes a button that names THAT site", () => {
  const { root, guard } = chat(`<p>${BENCH}/index.html#handrail=create_notebook and ${LAB}/index.html#handrail=create_project</p>`, () => ({ [BENCH]: "Benchwise", [LAB]: "LabTrack" }));
  assert.deepEqual(guard.scan(root), { kept: 2, removed: 0 });
  assert.deepEqual([...root.querySelectorAll("a.procedure-link")].map((a) => a.textContent), ["Open the guided walkthrough on Benchwise →", "Open the guided walkthrough on LabTrack →"]);
});

test("several sites: a forged link to a site that is not connected is removed, even if it looks like a Procedure Link", () => {
  const { root, guard } = chat(`<p>${EVIL}/#handrail=create_project and <a href="${EVIL}/index.html#handrail=x1">click</a></p>`, () => ({ [BENCH]: "Benchwise", [LAB]: "LabTrack" }));
  const result = guard.scan(root);
  assert.equal(result.kept, 0);
  assert.equal(result.removed, 2);
  assert.equal(root.querySelectorAll("a").length, 0);
  assert.doesNotMatch(root.textContent, /evil\.example\/#handrail/);
});

test("several sites: a look-alike origin, extra parts, or another site's key trick never pass", () => {
  const { root, guard } = chat(`<p>${LAB}.evil.example/#handrail=create_project ${LAB}/index.html?x=1#handrail=create_project ${BENCH}/index.html#handrail=a1&steps=1,2 http://user:pw@[::1]:8082/#handrail=create_project</p>`, () => ({ [BENCH]: "Benchwise", [LAB]: "LabTrack" }));
  assert.equal(guard.scan(root).kept, 0);
  assert.equal(root.querySelectorAll("a").length, 0);
});

test("several sites: a site that is removed or refused stops being trusted at once", () => {
  const connected = new Set([BENCH, LAB]);
  const { root, guard } = chat(`<p>${LAB}/index.html#handrail=create_project</p>`, () => Object.fromEntries([...connected].map((origin) => [origin, origin === LAB ? "LabTrack" : "Benchwise"])));
  connected.delete(LAB);
  assert.equal(guard.scan(root).removed, 1, "the guard asks again each time, so a removed site loses trust");
});

test("registry: only a connected site that can really guide is trusted for links, and the built-in partners always are", () => {
  HubRegistry.connections = { sites: [
    { origin: "https://ok.example", name: "Ok", status: "connected", canGuide: true },
    { origin: "https://nolinks.example", name: "NoGuide", status: "connected", canGuide: false },
    { origin: "https://down.example", name: "Down", status: "refused", canGuide: false },
    { origin: "https://checking.example", name: "Wait", status: "checking", canGuide: false },
  ] };
  const trusted = HubRegistry.trusted([{ origin: BENCH, name: "Benchwise" }]);
  assert.deepEqual(Object.keys(trusted).sort(), [BENCH, "https://ok.example"].sort());
  HubRegistry.connections = null;
  assert.deepEqual(Object.keys(HubRegistry.trusted([{ origin: BENCH, name: "Benchwise" }])), [BENCH]);
});
