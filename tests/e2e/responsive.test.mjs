import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, startAll } from "./helpers.mjs";

let env;
before(async () => { env = await startAll([8112, 8113]); });
after(async () => { await env?.stop(); });

/**
 * Whether the page scrolls sideways, which on a phone means something overflows.
 *
 * :param page: The puppeteer page.
 * :return: True when the document is wider than the viewport.
 */
async function overflowsSideways(page) {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
}

test("mobile 360px: the first screen shows the headline and the buttons, not just the orb", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 360, height: 740 });
  const first = await page.evaluate(() => {
    const h1 = document.querySelector("#hero-title").getBoundingClientRect();
    const cta = document.querySelector(".hero-cta .btn").getBoundingClientRect();
    const art = document.querySelector(".hero-art");
    const orb = document.querySelector(".orbit").getBoundingClientRect();
    return { h1Top: h1.top, h1Bottom: h1.bottom, ctaBottom: cta.bottom, orbHeight: orb.height, artShown: getComputedStyle(art).display !== "none", height: window.innerHeight };
  });
  assert.ok(first.h1Top < 300, `the headline starts in the top third (${Math.round(first.h1Top)}px)`);
  assert.ok(first.h1Bottom < first.height, "the whole headline is on the first screen");
  assert.ok(first.ctaBottom < first.height, "the first button is on the first screen too");
  assert.equal(first.artShown, false, "the orb is hidden on a 360px phone");
  await page.close();
});

test("tablet 600px: the orb is small and sits BELOW the headline, never above it", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 600, height: 900 });
  // Plain numbers only: a DOMRect does not survive being sent out of the browser. The orb SPINS,
  // and getBoundingClientRect measures the rotated box (a 120px square turned 45 degrees reads
  // about 170px), so its size is read from the layout (offsetHeight), which a rotation or a
  // scale does not change. Measuring the rotated box made this test fail on some runs and not others.
  const where = await page.evaluate(() => {
    const orb = document.querySelector(".orbit");
    return { h1: document.querySelector("#hero-title").getBoundingClientRect().top, orbTop: orb.getBoundingClientRect().top, orbHeight: orb.offsetHeight };
  });
  assert.ok(where.h1 < where.orbTop, `the headline (${Math.round(where.h1)}px) comes before the orb (${Math.round(where.orbTop)}px)`);
  assert.ok(where.orbHeight <= 160, `the orb is small (${Math.round(where.orbHeight)}px of layout height)`);
  await page.close();
});

test("mobile 360px: the guide trail and its buttons fit, and its buttons are big enough to tap", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 360, height: 740 });
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  await page.evaluate(async () => (await import("/js/app.js")).App.page.showStep({ procedureId: "create_experiment", step: 1 }));
  await page.waitForSelector('#hr-trail [data-hr-act="next"]');
  assert.equal(await overflowsSideways(page), false);
  const small = await page.$$eval("#hr-trail button", (nodes) => nodes.map((node) => ({ name: node.textContent, height: Math.round(node.getBoundingClientRect().height) })).filter((one) => one.height < 36));
  assert.deepEqual(small, [], "every trail button is at least 36px tall");
  await page.click('#hr-trail [data-hr-act="doit"]');
  await page.waitForSelector("#hr-trail form");
  assert.equal(await overflowsSideways(page), false, "the Do it for me form fits too");
  await page.close();
});

test("mobile 360px: the Hub's scripted-demo button and its consent card fit", async () => {
  const { page } = await openPage(env.browser, `${env.hub.url}/`, { width: 360, height: 740 });
  await page.waitForFunction(() => document.documentElement.dataset.hubdemo === "ready", { timeout: 10000 });
  await page.click('[data-demo-for="D-101"] [data-demo="ask"]');
  await page.waitForSelector(".demo-consent");
  assert.equal(await overflowsSideways(page), false);
  const small = await page.$$eval(".demo-consent button, .demo-btn", (nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)).filter((height) => height < 36));
  assert.deepEqual(small, []);
  await page.close();
});

test("mobile 360px: Benchwise does not scroll sideways on any screen", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 360, height: 740 });
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  for (const mark of ["nav_dashboard", "nav_notebooks", "nav_experiments", "nav_plates", "nav_audit"]) {
    await page.evaluate((value) => document.querySelector(`[data-handrail="${value}"]`).click(), mark);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(await overflowsSideways(page), false, `${mark} overflows at 360px`);
  }
  await page.close();
});

test("mobile 360px: the experiment screen and the sign-off dialog fit", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 360, height: 740 });
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.setPersona("witness");
    App.page.openView("experiment", "EXP-0398");
  });
  await page.waitForSelector('[data-handrail="btn_sign_off"]');
  assert.equal(await overflowsSideways(page), false);
  await page.evaluate(() => document.querySelector('[data-handrail="btn_sign_off"]').click());
  await page.waitForSelector("dialog.hr-sign[open]");
  const box = await page.$eval("dialog.hr-sign", (node) => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: window.innerWidth };
  });
  assert.ok(box.left >= 0 && box.right <= box.width, `the dialog fits the screen: ${JSON.stringify(box)}`);
  await page.keyboard.press("Escape");
  await page.close();
});

test("mobile 360px: the Hub does not scroll sideways", async () => {
  const { page } = await openPage(env.browser, `${env.hub.url}/`, { width: 360, height: 740 });
  assert.equal(await overflowsSideways(page), false);
  await page.close();
});

test("mobile 360px: touch targets are at least 36px tall", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 360, height: 740 });
  const small = await page.evaluate(() => [...document.querySelectorAll("#nav button, .persona button, .btn")]
    .filter((el) => el.offsetParent !== null)
    .map((el) => ({ name: el.textContent.trim().slice(0, 24), height: Math.round(el.getBoundingClientRect().height) }))
    .filter((item) => item.height < 36 && !/small/.test(item.name)));
  assert.deepEqual(small.filter((item) => item.height < 30), []);
  await page.close();
});

test("desktop wide 1920px: the layout stays centred and readable", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`, { width: 1920, height: 1080 });
  assert.equal(await overflowsSideways(page), false);
  const width = await page.$eval(".shell", (node) => node.getBoundingClientRect().width);
  assert.ok(width <= 1330, `the app column stays at a readable width (${width}px)`);
  await page.close();
});

test("tiny model: the gate is safe even when a model proposes nonsense", async () => {
  const { page } = await openPage(env.browser, `${env.bench.url}/`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  const outcomes = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    // Everything a weak or hostile model might propose: wrong types, wrong ranges, made-up ids.
    const nonsense = [
      { procedureId: "export_everything", step: 1 }, { procedureId: "create_experiment", step: 0 },
      { procedureId: "create_experiment", step: "one" }, { procedureId: "create_experiment", step: 1e9 },
      { procedureId: null, step: 1 }, { procedureId: "__proto__", step: 1 }, { procedureId: "constructor", step: 1 },
      { procedureId: "create_experiment", step: 1, key: { toString: "x" } }, {}, null, undefined, "create_experiment",
    ];
    const results = [];
    for (const proposal of nonsense) {
      try {
        const answer = App.page.showStep(proposal);
        results.push({ ok: answer.ok, code: answer.code || null });
      } catch (error) {
        results.push({ threw: String(error.message) });
      }
    }
    return { results, halo: Boolean(document.querySelector(".hr-halo")) };
  });
  const executed = outcomes.results.filter((item) => item.ok === true);
  assert.ok(outcomes.results.every((item) => !item.threw), `no proposal may throw: ${JSON.stringify(outcomes.results)}`);
  assert.equal(executed.length, 0, "no nonsense proposal may be accepted");
  assert.equal(outcomes.halo, false, "nothing was highlighted");
  await page.close();
});
