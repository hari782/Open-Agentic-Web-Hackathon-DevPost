import { Guide } from "../../benchwise/handrail/guide.js";
import { Planners } from "../../benchwise/handrail/planners.js";
import { PlanRunner } from "../../benchwise/handrail/runner.js";
import { makeWorld } from "./world.mjs";
import assert from "node:assert/strict";

/**
 * Build a guide bound to the page, as in the browser, but allowing the synthetic events a
 * jsdom test has to use (jsdom can never make a trusted event).
 *
 * :param trusted: True to accept untrusted events. False proves they are ignored.
 * :return: {world, guide}.
 */
export function setup(trusted = true) {
  const world = makeWorld();
  PlanRunner.install(world.page);
  const guide = new Guide({
    doc: world.doc,
    root: world.document,
    win: world.dom.window,
    getPersona: () => world.page.getState().persona,
    trailBox: world.document.querySelector("#hr-trail"),
    layout: false,
    planners: Planners.create(world.page),
    allowUntrusted: trusted,
  });
  world.page.attachGuide(guide);
  guide.bind(world.page);
  // The real page handles a submit itself; here nothing may navigate.
  world.document.addEventListener("submit", (event) => event.preventDefault());
  return { world, guide };
}

/**
 * Let the walk's zero-delay look at the page run.
 *
 * :param world: The test world.
 * :param ms: How long to wait.
 * :return: A promise.
 */
export function settle(world, ms = 20) {
  return new Promise((resolve) => world.dom.window.setTimeout(resolve, ms));
}

/**
 * Do what a person's click does: the guide sees the click first, then the page handles it.
 *
 * :param world: The test world.
 * :param mark: The control's data-handrail mark.
 * :param run: What the page does for that click.
 * :param key: The control's data-handrail-key, if it has one.
 */
export async function press(world, mark, run, key = null) {
  const selector = key ? `[data-handrail="${mark}"][data-handrail-key="${key}"]` : `[data-handrail="${mark}"]`;
  const element = world.document.querySelector(selector);
  assert.ok(element, `${mark} is on screen`);
  element.dispatchEvent(new world.dom.window.MouseEvent("click", { bubbles: true, cancelable: true }));
  run();
  await settle(world);
}

/**
 * The step number the trail marks as current.
 *
 * :param world: The test world.
 * :return: The number, or 0 when no step is marked.
 */
export function nowStep(world) {
  const item = world.document.querySelector("#hr-trail li.now");
  return item ? Number(item.dataset.step) : 0;
}
