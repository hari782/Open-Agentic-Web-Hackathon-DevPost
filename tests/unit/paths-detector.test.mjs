import test from "node:test";
import assert from "node:assert/strict";
import { PathDetector } from "../../benchwise/handrail/paths.js";
import { INTENTS, SEQ } from "./paths-helpers.mjs";

test("detector: two repeats give no offer, three do", () => {
  const detector = new PathDetector(INTENTS);
  assert.equal(detector.candidates([...SEQ, "_", ...SEQ]).length, 0);
  const found = detector.candidates([...SEQ, "_", ...SEQ, "_", ...SEQ]);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].steps, SEQ);
  assert.equal(found[0].count, 3);
});

test("detector: an unknown event breaks a run, so noise is never glued into a path", () => {
  const detector = new PathDetector(INTENTS);
  const events = ["nav.notebooks", "SECRET.click", "experiment.new", "nav.notebooks", "SECRET.click", "experiment.new", "nav.notebooks", "SECRET.click", "experiment.new"];
  assert.equal(detector.candidates(events).length, 0);
});

test("detector: a shortcut is made only of published intents", () => {
  const detector = new PathDetector(INTENTS);
  const events = Array.from({ length: 4 }, () => ["nav.notebooks", "delete.everything"]).flat();
  assert.equal(detector.candidates(events).length, 0);
  assert.equal(detector.known("delete.everything"), false);
  assert.equal(detector.known("__proto__"), false);
  assert.equal(detector.known("constructor"), false);
});

test("detector: overlapping repeats in one run are not double counted", () => {
  const detector = new PathDetector(INTENTS);
  const events = ["nav.notebooks", "experiment.new", "nav.notebooks", "experiment.new"];
  assert.equal(detector.candidates(events).length, 0, "two real repeats, not three");
});

test("detector: the longest path wins over its own prefix", () => {
  const detector = new PathDetector(INTENTS);
  const long = ["nav.notebooks", "experiment.new", "entry.log"];
  const found = detector.candidates([...long, "_", ...long, "_", ...long]);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].steps, long);
});

test("detector: a path longer than the maximum is never offered", () => {
  const detector = new PathDetector(INTENTS);
  const six = ["nav.notebooks", "nav.experiments", "experiment.new", "entry.log", "nav.notebooks", "nav.experiments"];
  const found = detector.candidates([...six, "_", ...six, "_", ...six]);
  assert.ok(found.every((item) => item.steps.length <= PathDetector.MAX_LEN));
});

test("detector: an empty history gives no offer", () => {
  const detector = new PathDetector(INTENTS);
  assert.deepEqual(detector.candidates([]), []);
  assert.deepEqual(new PathDetector(null).candidates(["a", "b", "a", "b", "a", "b"]), []);
});
