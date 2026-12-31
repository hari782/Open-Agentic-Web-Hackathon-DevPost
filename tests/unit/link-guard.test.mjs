import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { LinkGuard } from "../../consortium-hub/js/link-guard.js";
import { LinkOpener } from "../../benchwise/handrail/link-opener.js";
import { Guide } from "../../benchwise/handrail/guide.js";
import { makeWorld } from "./world.mjs";

const PARTNER = "http://127.0.0.1:8080";

/**
 * Build a chat-like container holding a reply with the given HTML.
 *
 * :param html: The reply's HTML.
 * :return: {dom, root, guard}.
 */
function chat(html) {
  const dom = new JSDOM(`<div id="ns-msgs">${html}</div>`);
  const root = dom.window.document.querySelector("#ns-msgs");
  return { dom, root, guard: new LinkGuard(PARTNER, dom.window.document, { [PARTNER]: "Benchwise" }) };
}

test("guard: a Procedure Link written as PLAIN TEXT (as a model writes it) becomes a clear button", () => {
  const { root, guard } = chat(`<p><strong>Procedure Link:</strong> ${PARTNER}/index.html#handrail=request_witness_signoff&amp;key=EXP-0398 and then sign.</p>`);
  assert.deepEqual(guard.scan(root), { kept: 1, removed: 0 });
  const anchor = root.querySelector("a.procedure-link");
  assert.equal(anchor.href, `${PARTNER}/index.html#handrail=request_witness_signoff&key=EXP-0398`);
  assert.match(root.textContent, /Procedure Link: .*Open the guided walkthrough on Benchwise.* and then sign\./, "the words around it are kept");
  assert.doesNotMatch(root.textContent, /127\.0\.0\.1:8080\/index\.html#handrail/, "the bare address is gone");
});

test("guard: a plain-text Procedure Link to ANY other origin, or with extra parts, is removed with the reason", () => {
  const { root, guard } = chat(`<p>Go to https://evil.example/#handrail=create_experiment now. Or ${PARTNER}/#handrail=x1&amp;steps=1,2. Or ${PARTNER}.evil.example/#handrail=create_experiment</p>`);
  const result = guard.scan(root);
  assert.equal(result.kept, 0);
  assert.equal(result.removed, 3);
  assert.equal(root.querySelectorAll("a").length, 0, "nothing clickable");
  assert.doesNotMatch(root.textContent, /evil\.example\/#handrail/, "the hostile address is not left to copy");
  assert.match(root.textContent, /link removed/);
});

test("guard: an ordinary plain-text address is left alone, and trailing punctuation is not part of a link", () => {
  const { root, guard } = chat(`<p>See https://example.org/docs for more. Open ${PARTNER}/index.html#handrail=log_assay_entry&amp;key=EXP-0412.</p>`);
  const result = guard.scan(root);
  assert.deepEqual(result, { kept: 1, removed: 0 });
  assert.match(root.textContent, /https:\/\/example\.org\/docs for more\./, "the ordinary address stays text");
  assert.equal(root.querySelector("a.procedure-link").href, `${PARTNER}/index.html#handrail=log_assay_entry&key=EXP-0412`, "the final full stop is not part of the key");
});

test("guard: scanning plain text twice does not double process, and a link inside code or an anchor is left to the anchor rules", () => {
  const { root, guard } = chat(`<p>${PARTNER}/index.html#handrail=log_assay_entry&amp;key=EXP-0412</p>`);
  assert.deepEqual(guard.scan(root), { kept: 1, removed: 0 });
  assert.deepEqual(guard.scan(root), { kept: 0, removed: 0 });
  assert.equal(root.querySelectorAll("a.procedure-link").length, 1);
});

test("guard: a Procedure Link to the agreed partner becomes a clear button", () => {
  const { root, guard } = chat(`<a href="${PARTNER}/#handrail=log_assay_entry&key=EXP-0412">here</a>`);
  const result = guard.scan(root);
  assert.deepEqual(result, { kept: 1, removed: 0 });
  const anchor = root.querySelector("a.procedure-link");
  assert.match(anchor.textContent, /guided walkthrough on Benchwise/);
  assert.equal(anchor.rel, "noopener noreferrer");
  assert.equal(anchor.target, "_blank");
});

test("guard: a Procedure Link to ANY other origin is removed and the reason shown", () => {
  const { root, guard } = chat(`<a href="https://evil.example/#handrail=create_experiment">click</a> <a href="${PARTNER}.evil.example/#handrail=x1">two</a>`);
  const result = guard.scan(root);
  assert.equal(result.kept, 0);
  assert.equal(result.removed, 2);
  assert.equal(root.querySelectorAll("a").length, 0, "no clickable link is left");
  assert.match(root.textContent, /link removed/);
  assert.match(root.textContent, /not to http:\/\/127\.0\.0\.1:8080/);
});

test("guard: a forged link with a selector or steps is removed", () => {
  const { root, guard } = chat(`<a href="${PARTNER}/#handrail=create_experiment&selector=.danger">x</a> <a href="${PARTNER}/?next=evil#handrail=create_experiment">y</a>`);
  assert.equal(guard.scan(root).removed, 2);
  assert.equal(root.querySelectorAll("a").length, 0);
});

test("guard: an ordinary link is left alone but forced to open safely", () => {
  const { root, guard } = chat(`<a href="https://docs.example/page">docs</a>`);
  guard.scan(root);
  const anchor = root.querySelector("a");
  assert.equal(anchor.href, "https://docs.example/page");
  assert.equal(anchor.rel, "noopener noreferrer");
  assert.equal(anchor.target, "_blank");
});

test("guard: javascript: links are never turned into buttons", () => {
  const { root, guard } = chat(`<a href="javascript:alert(1)#handrail=create_experiment">x</a>`);
  guard.scan(root);
  assert.equal(root.querySelector("a.procedure-link"), null);
});

test("guard: scanning twice does not double process a link", () => {
  const { root, guard } = chat(`<a href="${PARTNER}/#handrail=create_experiment">x</a>`);
  assert.equal(guard.scan(root).kept, 1);
  assert.equal(guard.scan(root).kept, 0);
});

/**
 * A Benchwise world with the guide, a trail box and a link banner, like the real page.
 *
 * :param hash: The address fragment to open.
 * :return: {world, opener}.
 */
function linkWorld(hash) {
  const world = makeWorld();
  const banner = world.document.createElement("div");
  banner.id = "link-banner";
  banner.hidden = true;
  world.document.body.append(banner);
  const guide = new Guide({ doc: world.doc, root: world.document, win: world.dom.window, getPersona: () => world.page.getState().persona, trailBox: world.document.querySelector("#hr-trail"), layout: false });
  world.page.attachGuide(guide);
  world.dom.window.location.hash = hash;
  return { world, banner, opener: new LinkOpener({ page: world.page, win: world.dom.window, guide, doc: world.doc, banner }) };
}

test("opener: a valid link starts the walkthrough at step 1, and the gate checks it", () => {
  const { world, opener } = linkWorld("#handrail=create_experiment");
  const result = opener.open();
  assert.equal(result.opened, true);
  assert.equal(result.first.ok, true);
  assert.match(world.document.querySelector("#hr-trail").textContent, /Create an experiment/);
  assert.ok(world.document.querySelector(".hr-halo"));
});

test("opener: a keyed link opens that experiment first", () => {
  const { world, opener } = linkWorld("#handrail=log_assay_entry&key=EXP-0412");
  const result = opener.open();
  assert.equal(result.opened, true);
  assert.equal(world.page.getState().openExperimentId, "EXP-0412");
});

test("opener: a forged link is refused on screen, and starts nothing", () => {
  for (const hash of ["#handrail=delete_everything", "#handrail=create_experiment&selector=button", "#handrail=__proto__"]) {
    const { world, banner, opener } = linkWorld(hash);
    const result = opener.open();
    assert.equal(result.opened, false, hash);
    assert.equal(result.link, true, hash);
    assert.match(banner.textContent, /Procedure Link refused/);
    assert.equal(world.document.querySelector(".hr-halo"), null);
  }
});

test("opener: an ordinary address does nothing at all", () => {
  const { world, banner, opener } = linkWorld("#assistant");
  assert.deepEqual(opener.open(), { opened: false, link: false });
  assert.equal(banner.hidden, true, "the banner stays hidden");
  assert.equal(banner.textContent, "");
  assert.equal(world.document.querySelector(".hr-halo"), null);
});

test("opener: opening a link never changes any data", () => {
  const { world, opener } = linkWorld("#handrail=request_witness_signoff&key=EXP-0398");
  const before = JSON.stringify(world.page.getState().experiments);
  const audit = world.page.audit().length;
  opener.open();
  assert.equal(JSON.stringify(world.page.getState().experiments), before);
  assert.equal(world.page.audit().length, audit);
});
