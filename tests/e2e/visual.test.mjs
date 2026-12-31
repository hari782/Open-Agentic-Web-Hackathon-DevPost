import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, startAll } from "./helpers.mjs";
import { measure } from "./contrast-tools.mjs";

// Visual defects a real person sees but a data test never would: unreadable text, a link button
// whose text matches its background, a dimming ring left over the chat, and a plan card the
// visitor cannot find. Each is measured in real Chrome.
let env;
before(async () => { env = await startAll([8134, 8135]); });
after(async () => { await env?.stop(); });

for (const [name, site] of [["Benchwise", "bench"], ["the Hub", "hub"]]) {
  test(`readable: every line in ${name}'s AI settings panel and chat header is at least 4.5:1`, async () => {
    const { page } = await openPage(env.browser, `${env[site].url}/`);
    await page.waitForSelector("#ns-key", { timeout: 20000 });
    await page.evaluate(() => document.querySelectorAll("details").forEach((node) => { node.open = true; }));
    const rows = await page.evaluate(measure, ".assistant-settings, #agent-app");
    assert.ok(rows.length > 15, `the panel has text to check (${rows.length})`);
    const weak = rows.filter((row) => row.ratio < 4.5).map((row) => `${row.ratio.toFixed(2)} "${row.text}"`);
    assert.deepEqual(weak, [], "no unreadable text");
    await page.close();
  });
}

test("readable: the Hub's Procedure Link button is white text on dark teal inside a real reply bubble", async () => {
  const { page } = await openPage(env.browser, `${env.hub.url}/`);
  await page.waitForSelector("#ns-key", { timeout: 20000 });
  await page.evaluate(() => {
    const bubble = document.createElement("div");
    bubble.className = "ns-msg bot";
    const rich = document.createElement("div");
    rich.className = "ns-rich";
    const link = document.createElement("a");
    link.className = "procedure-link";
    link.href = "http://127.0.0.1:8080/#handrail=request_witness_signoff&key=EXP-0398";
    link.textContent = "Open the guided walkthrough on Benchwise →";
    rich.append(link);
    bubble.append(rich);
    document.querySelector(".ns-msgs").append(bubble);
  });
  const rows = await page.evaluate(measure, ".procedure-link");
  assert.equal(rows.length, 1);
  assert.ok(rows[0].ratio >= 4.5, `link text is ${rows[0].ratio.toFixed(2)}:1`);
  assert.equal(await page.$eval(".procedure-link", (node) => getComputedStyle(node).textDecorationLine), "none", "a button, not an underlined link");
  await page.close();
});
test("tour bar: Pause and Stop are two separate buttons, and a REAL click on each does what it says", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.evaluate(() => { window.__tourDelay = 600; });
  await page.click("#take-tour");
  await page.waitForSelector("#tour-bar:not([hidden])", { timeout: 5000 });
  const boxes = await page.evaluate(() => ["#tour-pause", "#tour-stop"].map((selector) => {
    const box = document.querySelector(selector).getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
  }));
  assert.ok(boxes[0].bottom <= boxes[1].top + 1, `Pause (${Math.round(boxes[0].top)}-${Math.round(boxes[0].bottom)}) sits above Stop (${Math.round(boxes[1].top)}-${Math.round(boxes[1].bottom)}): they do not overlap`);
  // The point at the centre of each button must hit THAT button: this is what a person's click does.
  const hits = await page.evaluate(() => ["#tour-pause", "#tour-stop"].map((selector) => {
    const box = document.querySelector(selector).getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.id;
  }));
  assert.deepEqual(hits, ["tour-pause", "tour-stop"], "each button is what is under its own centre");
  await page.click("#tour-pause");
  assert.equal(await page.$eval("#tour-pause", (node) => node.textContent), "Resume", "a real click on Pause pauses the tour");
  assert.equal(await page.$eval("#tour-pause", (node) => node.getAttribute("aria-pressed")), "true");
  await page.click("#tour-pause");
  assert.equal(await page.$eval("#tour-pause", (node) => node.textContent), "Pause", "and a second click resumes it");
  await page.click("#tour-stop");
  await page.waitForSelector("#tour-bar[hidden]", { timeout: 3000 });
  await page.close();
});

test("tour: when it ends, the recorded Worn Paths demo card does not stay on the Dashboard", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.evaluate(async () => {
    const { WornBoot } = await import("/js/worn-boot.js");
    window.__worn = WornBoot.worn;
    WornBoot.worn.timing = { step: 20, session: 20 };
    await WornBoot.worn.startReplay();
  });
  assert.ok(await page.$eval("#worn-paths", (node) => /Recorded demo|recorded demo|Seen 3 times|Do these 3 steps/i.test(node.textContent) || node.querySelector(".worn-card")), "the demo card is on screen before it ends");
  await page.evaluate(() => window.__worn.stopReplay());
  assert.equal(await page.$eval("#worn-paths", (node) => /demo/i.test(node.textContent) && !/practice sessions/i.test(node.textContent)), false, "no demo card is left behind");
  assert.equal(await page.evaluate(() => Boolean(window.__worn.demo)), false);
  await page.close();
});



test("role switch: in a real browser the halo lands on the role control, and only a real click changes the role", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  const shown = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    const found = App.page.findProcedure("How do I switch to the witness role?");
    const step = App.page.showStep({ procedureId: found.candidates[0].id, step: 1 });
    return { id: found.candidates[0].id, ok: step.ok, persona: App.page.getState().persona };
  });
  assert.deepEqual(shown, { id: "switch_to_witness", ok: true, persona: "scientist" }, "pointing does not switch the role");
  await page.waitForSelector(".hr-halo");
  const onControl = await page.evaluate(() => {
    const ring = document.querySelector(".hr-halo").getBoundingClientRect();
    const box = document.querySelector('[data-handrail="persona_witness"]').getBoundingClientRect();
    return Math.max(Math.abs(box.left - 8 - ring.left), Math.abs(box.top - 8 - ring.top));
  });
  assert.ok(onControl < 4, `the ring sits on the Witness control (${onControl}px off)`);
  assert.equal(await page.$eval("#persona-witness", (node) => node.getAttribute("aria-pressed")), "false");
  await page.click("#persona-witness");
  assert.equal(await page.$eval("#persona-witness", (node) => node.getAttribute("aria-pressed")), "true", "the person's own click switches the role");
  await page.close();
});


test("no leftover dimming: when the control a ring points at leaves the page, the ring goes with it", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.showStep({ procedureId: "create_experiment", step: 1 });
  });
  await page.waitForSelector(".hr-halo");
  assert.equal(await page.$eval(".hr-halo", (node) => node.hidden), false, "the ring shows while its control is on screen");
  // The control leaves the screen, as it does when the chat or a panel redraws.
  await page.evaluate(() => {
    window.__ring = document.querySelector(".hr-halo");
    document.querySelector('[data-handrail="nav_notebooks"]').style.display = "none";
  });
  await page.waitForFunction(() => window.__ring.hidden === true, { timeout: 2000 });
  assert.equal(await page.evaluate(() => getComputedStyle(window.__ring).display), "none", "a hidden ring dims nothing");
  await page.evaluate(() => { document.querySelector('[data-handrail="nav_notebooks"]').style.display = ""; });
  await page.waitForFunction(() => window.__ring.hidden === false, { timeout: 2000 });
  await page.close();
});

test("plan card: a plan proposed from the chat is brought into view, with a way back to the chat", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.evaluate(() => document.querySelector("#assistant").scrollIntoView({ behavior: "instant" }));
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.proposePlan({ title: "Make a notebook", steps: [{ kind: "create_notebook", title: "Solubility", project: "Pharma" }] });
  });
  await page.waitForSelector("#plan-card:not([hidden])");
  const onScreen = await page.evaluate(() => {
    const box = document.querySelector('[data-handrail="btn_plan_approve"]').getBoundingClientRect();
    return box.top >= 0 && box.bottom <= window.innerHeight;
  });
  assert.equal(onScreen, true, "the approve button is on screen without the visitor hunting for it");
  assert.equal(await page.$eval("#plan-card .plan-back a", (node) => node.getAttribute("href")), "#assistant");
  await page.close();
});
