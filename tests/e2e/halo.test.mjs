import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startAll } from "./helpers.mjs";
import { click, expectOn, frames, open, startRecording } from "./halo-tools.mjs";

let env;
before(async () => { env = await startAll([8122, 8123]); });
after(async () => { await env?.stop(); });

test("halo: on every frame of a person's walkthrough the ring sits on its control (never floats beside it)", async () => {
  const { page, context } = await open(env, "#handrail=log_assay_entry&key=EXP-0412");
  await page.waitForSelector(".hr-halo");
  await startRecording(page);
  await expectOn(page, "nav_experiments");
  await click(page, "nav_experiments");
  await expectOn(page, "btn_open_experiment", "EXP-0412");
  await click(page, "btn_open_experiment", "EXP-0412");
  await expectOn(page, "btn_log_entry");
  await click(page, "btn_log_entry");
  await expectOn(page, "fld_entry_plate");
  const result = await frames(page);
  assert.ok(result.seen > 60, `enough frames were sampled (${result.seen})`);
  assert.deepEqual(result.bad.slice(0, 5), [], `the ring was off its control on ${result.bad.length} of ${result.seen} frames (worst ${Math.round(result.worst)}px)`);
  await page.close();
  await context.close();
});

test("halo: the ring is placed at once when a step changes, and still right two frames later", async () => {
  const { page, context } = await open(env);
  await page.evaluate(async () => (await import("/js/app.js")).App.page.showStep({ procedureId: "create_experiment", step: 1 }));
  await page.waitForSelector(".hr-halo");
  const gap = await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    document.querySelector('[data-handrail="nav_notebooks"]').click();
    const measure = () => {
      const ring = document.querySelector(".hr-halo").getBoundingClientRect();
      const target = document.querySelector('[data-handrail="btn_new_experiment"]');
      if (!target) {
        return null;
      }
      const box = target.getBoundingClientRect();
      return Math.max(Math.abs(box.left - 8 - ring.left), Math.abs(box.top - 8 - ring.top));
    };
    App.page.guide.showStep("create_experiment", 2);
    const right = measure();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { right, after: measure() };
  });
  assert.ok(gap.right !== null && gap.right < 4, `placed at once (${gap.right}px)`);
  assert.ok(gap.after < 4, `and still placed two frames later (${gap.after}px)`);
  await page.close();
  await context.close();
});

test("halo: scrolling the page by hand never leaves the ring behind", async () => {
  const { page, context } = await open(env);
  await page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    App.page.openView("experiments");
    App.page.showStep({ procedureId: "log_assay_entry", step: 2, key: "EXP-0412" });
  });
  await page.waitForSelector(".hr-halo");
  await startRecording(page);
  await expectOn(page, "btn_open_experiment", "EXP-0412");
  for (const y of [0, 300, 120, 700, 40]) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "auto" }), y);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const result = await frames(page);
  assert.ok(result.seen > 20);
  assert.deepEqual(result.bad.slice(0, 5), [], `ring off its control on ${result.bad.length} frames`);
  await page.close();
  await context.close();
});
