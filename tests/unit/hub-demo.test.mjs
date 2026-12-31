import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { HubDemo } from "../../consortium-hub/js/hub-demo.js";
import { HubDemoView } from "../../consortium-hub/js/hub-demo-view.js";
import { HubData } from "../../consortium-hub/js/hub-data.js";

const PARTNER = "http://127.0.0.1:8080";
const ANSWER = { found: true, procedureId: "log_assay_entry", title: "Log an assay result with sample metadata", steps: ["Open Experiments in the left menu.", "Click Log entry."], link: "https://evil.example/#handrail=create_experiment" };

/**
 * Build the Hub's card area with a stubbed bridge call.
 *
 * :param ask: The stand-in for the bridge call.
 * :param partner: The partner origin, or null.
 * :return: {document, list, calls, demo}.
 */
function hub(ask, partner = PARTNER) {
  const dom = new JSDOM("<body><div id=\"deliverable-list\"></div></body>", { url: "http://localhost:8081/" });
  const document = dom.window.document;
  const esc = (text) => String(text).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const list = document.querySelector("#deliverable-list");
  list.innerHTML = HubData.deliverables().map((item) => `<article data-deliverable="${item.id}">${HubDemoView.button(item, esc)}</article>`).join("");
  const calls = [];
  const demo = new HubDemo({ doc: document, partner, ask: async (...args) => { calls.push(args); return ask(...args); } });
  demo.watch(list);
  return { document, list, calls, demo };
}

/**
 * Click a button inside one card.
 *
 * :param world: The result of hub().
 * :param id: The deliverable id.
 * :param action: The data-demo value.
 */
function press(world, id, action) {
  world.list.querySelector(`[data-demo-for="${id}"] [data-demo="${action}"]`).click();
}

const later = () => new Promise((resolve) => setTimeout(resolve, 10));

test("hub demo: only deliverables that are still needed get the button, labelled as scripted", () => {
  const world = hub(async () => ANSWER);
  assert.deepEqual([...world.list.querySelectorAll("[data-demo-for]")].map((node) => node.dataset.demoFor), ["D-101", "D-103"]);
  assert.equal(world.list.querySelectorAll('[data-deliverable="D-102"] button').length, 0, "a delivered item has nothing to ask");
  assert.match(world.list.textContent, /Scripted demo, no AI model/);
});

test("hub demo: the button shows a consent card first and sends NOTHING", () => {
  const world = hub(async () => ANSWER);
  press(world, "D-101", "ask");
  assert.equal(world.calls.length, 0, "no call before the visitor agrees");
  const card = world.list.querySelector(".demo-consent");
  assert.match(card.textContent, new RegExp(PARTNER.replace(/\./g, "\\.")));
  assert.match(card.textContent, /How do we log the ABL1 binding result/);
  assert.match(card.textContent, /No AI model/);
  assert.deepEqual([...card.querySelectorAll("button")].map((node) => node.textContent), ["Allow once", "Decline"]);
});

test("hub demo: Decline sends nothing and says so", async () => {
  const world = hub(async () => ANSWER);
  press(world, "D-101", "ask");
  press(world, "D-101", "decline");
  await later();
  assert.equal(world.calls.length, 0);
  assert.match(world.list.textContent, /Declined\. Nothing was sent/);
  assert.equal(world.list.querySelector("a"), null);
});

test("hub demo: Allow sends exactly the fixed question to the partner, then shows steps and a link BUILT IN CODE", async () => {
  const world = hub(async () => ANSWER);
  press(world, "D-101", "ask");
  press(world, "D-101", "allow");
  await later();
  assert.deepEqual(world.calls, [[PARTNER, HubData.ASKS["D-101"].request, "EXP-0412"]]);
  const anchor = world.list.querySelector("a.procedure-link");
  assert.ok(anchor, "LinkGuard accepted the link and made it a clear button");
  assert.equal(anchor.href, `${PARTNER}/index.html#handrail=log_assay_entry&key=EXP-0412`);
  assert.equal(world.list.querySelectorAll("li").length, 2);
  assert.doesNotMatch(world.list.innerHTML, /evil\.example/, "the link text Benchwise sent back is never used");
});

test("hub demo: a bad procedure id from the partner makes no link, a refusal shows no link, an error invents nothing", async () => {
  for (const [answer, expected] of [
    [{ ...ANSWER, procedureId: "x y z" }, /invalid id/],
    [{ found: false, reason: "Benchwise has no control for that. It will not invent one." }, /no procedure/],
    [{ ...ANSWER, procedureId: "log_assay_entry; drop" }, /invalid id/],
  ]) {
    const world = hub(async () => answer);
    press(world, "D-103", "ask");
    press(world, "D-103", "allow");
    await later();
    assert.match(world.list.textContent, expected);
    assert.equal(world.list.querySelector("a"), null, "no link");
  }
  const failing = hub(async () => { throw new Error("Action bridge unavailable"); });
  press(failing, "D-101", "ask");
  press(failing, "D-101", "allow");
  await later();
  assert.match(failing.list.textContent, /did not answer/);
  assert.match(failing.list.textContent, /nothing was invented/);
  assert.equal(failing.list.querySelector("a"), null);
});

test("hub demo: Benchwise's text can never inject markup, and no partner means nobody is asked", async () => {
  const world = hub(async () => ({ ...ANSWER, title: "<img src=x onerror=alert(1)>", steps: ["<b>bold</b>"] }));
  press(world, "D-101", "ask");
  press(world, "D-101", "allow");
  await later();
  assert.equal(world.list.querySelector("img"), null);
  assert.equal(world.list.querySelector("b"), null);
  const none = hub(async () => ANSWER, null);
  press(none, "D-101", "ask");
  assert.match(none.list.textContent, /nobody to ask/);
  assert.equal(none.calls.length, 0);
});
