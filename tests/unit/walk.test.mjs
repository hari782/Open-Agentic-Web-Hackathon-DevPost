import test from "node:test";
import assert from "node:assert/strict";
import { setup, settle, press, nowStep } from "./walk-helpers.mjs";

test("walk: using the highlighted control moves the halo to the next step, and the gate checks it", async () => {
  const { world, guide } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  assert.equal(nowStep(world), 1);
  await press(world, "nav_notebooks", () => world.page.openView("notebooks"));
  assert.equal(nowStep(world), 2, "step 2 is now current");
  await press(world, "btn_new_experiment", () => world.page.togglePanel("new-experiment"));
  assert.equal(nowStep(world), 3);
  assert.equal(guide.spotlight.targets[0].dataset.handrail, "fld_experiment_notebook", "the halo moved to the next real control");
});

test("walk: an untrusted click never advances the guide", async () => {
  const { world } = setup(false);
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  await press(world, "nav_notebooks", () => {});
  assert.equal(nowStep(world), 1, "a script's click does not count as the person's");
});

test("walk: clicking some other control does not advance", async () => {
  const { world } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  await press(world, "nav_audit", () => world.page.openView("audit"));
  assert.equal(nowStep(world), 1, "still on step 1: the person went somewhere else");
});

test("walk: step 3 btn_log_entry advances to step 4 fld_entry_plate (the senior's case)", async () => {
  const { world, guide } = setup();
  world.page.openView("experiment", "EXP-0412");
  world.page.showStep({ procedureId: "log_assay_entry", step: 3, key: "EXP-0412" });
  assert.equal(nowStep(world), 3);
  await press(world, "btn_log_entry", () => world.page.togglePanel("log-entry"));
  assert.equal(nowStep(world), 4);
  assert.equal(guide.spotlight.targets[0].dataset.handrail, "fld_entry_plate");
});

test("walk: a form field advances on a pick, and on typing after a pause, not while empty", async () => {
  const { world } = setup();
  world.page.openView("experiment", "EXP-0412");
  world.page.togglePanel("log-entry");
  world.page.showStep({ procedureId: "log_assay_entry", step: 4, key: "EXP-0412" });
  const plate = world.document.querySelector('[data-handrail="fld_entry_plate"]');
  plate.dispatchEvent(new world.dom.window.Event("change", { bubbles: true }));
  await settle(world);
  assert.equal(nowStep(world), 5, "choosing a plate moves on");
  const readout = world.document.querySelector('[data-handrail="fld_entry_readout"]');
  readout.dispatchEvent(new world.dom.window.Event("input", { bubbles: true }));
  await settle(world, 900);
  assert.equal(nowStep(world), 5, "an empty box does not count");
  readout.value = "42";
  readout.dispatchEvent(new world.dom.window.Event("input", { bubbles: true }));
  await settle(world, 900);
  assert.equal(nowStep(world), 6, "typing a value moves on after a pause");
});

test("walk: a Save the page refuses does not advance; a Save that works does", async () => {
  const { world } = setup();
  world.page.openView("experiment", "EXP-0412");
  world.page.togglePanel("log-entry");
  world.page.showStep({ procedureId: "log_assay_entry", step: 6, key: "EXP-0412" });
  await press(world, "btn_save_entry", () => world.page.saveEntry({ experimentId: "EXP-0412", plate: 1, readout: Number.NaN }));
  assert.equal(nowStep(world), 6, "an empty readout was refused, so the guide waits");
  await press(world, "btn_save_entry", () => {
    world.page.saveEntry({ experimentId: "EXP-0412", plate: 1, readout: 12 });
    world.page.togglePanel(null);
  });
  assert.equal(nowStep(world), 7, "after a real save the guide moves to attaching metadata");
});

test("walk: finishing the last step ends the walkthrough with a message", async () => {
  const { world, guide } = setup();
  world.page.showStep({ procedureId: "view_audit_trail", step: 1 });
  await press(world, "nav_audit", () => world.page.openView("audit"));
  assert.equal(nowStep(world), 2);
  world.document.querySelector('#hr-trail [data-hr-act="next"]').click();
  assert.equal(guide.current, null);
  assert.match(world.document.querySelector("#hr-trail").textContent, /last step/);
});

test("trail: Next, Show me and Do it for me buttons exist, and Next never skips past what the gate cannot prove", async () => {
  const { world } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  const labels = [...world.document.querySelectorAll("#hr-trail .hr-actions button")].map((button) => button.textContent);
  assert.deepEqual(labels, ["Next", "Show me", "Do it for me", "Close guide"]);
  world.document.querySelector('#hr-trail [data-hr-act="next"]').click();
  assert.equal(nowStep(world), 0, "Notebooks was never opened, so step 2's button is not on screen");
  assert.match(world.document.querySelector("#hr-trail").textContent, /not-on-page/);
  assert.equal(world.document.querySelector(".hr-halo"), null, "no halo for a control the gate cannot prove");
  const recover = [...world.document.querySelectorAll("#hr-trail .hr-actions button")].map((button) => button.textContent);
  assert.deepEqual(recover, ["Show me", "Do it for me", "Close guide"], "the refusal still offers a way forward");
  world.document.querySelector('#hr-trail [data-hr-act="show"]').click();
  assert.equal(nowStep(world), 2, "Show me opened Notebooks and the gate now proves step 2");
  assert.equal(world.document.querySelectorAll(".hr-halo").length, 1);
});

test("trail: Next moves on when the person really did the step", async () => {
  const { world } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 1 });
  world.page.openView("notebooks");
  await settle(world);
  assert.equal(nowStep(world), 1, "the guide waits for the person's click, not for the page changing");
  world.document.querySelector('#hr-trail [data-hr-act="next"]').click();
  assert.equal(nowStep(world), 2);
});

test("trail: Show me brings up the screen and panel of the step, then points at it", async () => {
  const { world, guide } = setup();
  world.page.showStep({ procedureId: "create_experiment", step: 3 });
  assert.match(world.document.querySelector("#hr-trail").textContent, /not-on-page/);
  world.document.querySelector('#hr-trail [data-hr-act="show"]').click();
  assert.equal(world.page.ui.view, "notebooks");
  assert.equal(world.page.ui.panel, "new-experiment");
  assert.equal(guide.spotlight.targets[0].dataset.handrail, "fld_experiment_notebook");
  assert.equal(world.page.getState().experiments.length, 3, "Show me changed no data");
});

