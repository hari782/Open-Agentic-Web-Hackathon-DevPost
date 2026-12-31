import test from "node:test";
import assert from "node:assert/strict";
import { INTENTS, PathStore, SEQ, feed, memory } from "./paths-helpers.mjs";

test("store: nothing is recorded before the person opts in", () => {
  const storage = memory();
  const store = new PathStore(INTENTS, storage);
  feed(store, [...SEQ, "_", ...SEQ, "_", ...SEQ]);
  assert.equal(storage.data.size, 0, "not a single byte was written");
  assert.equal(store.suggestion(), null);
});

test("store: after opt-in, three repeats produce a suggestion", () => {
  const store = new PathStore(INTENTS, memory());
  store.optIn();
  feed(store, [...SEQ, "_", ...SEQ, "_", ...SEQ]);
  const suggestion = store.suggestion();
  assert.deepEqual(suggestion.steps, SEQ);
  assert.equal(suggestion.count, 3);
});

test("store: Not now hides that shortcut but keeps learning", () => {
  const store = new PathStore(INTENTS, memory());
  store.optIn();
  feed(store, [...SEQ, "_", ...SEQ, "_", ...SEQ]);
  store.dismiss(store.suggestion().key);
  assert.equal(store.suggestion(), null);
  assert.equal(store.active(), true);
});

test("store: Never turns learning off, forgets everything and records nothing more", () => {
  const store = new PathStore(INTENTS, memory());
  store.optIn();
  feed(store, [...SEQ, "_", ...SEQ]);
  store.never();
  assert.equal(store.active(), false);
  assert.equal(store.summary().eventCount, 0);
  feed(store, [...SEQ, "_", ...SEQ, "_", ...SEQ]);
  assert.equal(store.suggestion(), null);
  assert.equal(store.summary().eventCount, 0);
});

test("store: delete all removes every stored byte", () => {
  const storage = memory();
  const store = new PathStore(INTENTS, storage);
  store.optIn();
  feed(store, SEQ);
  assert.ok(storage.data.size > 0);
  store.deleteAll();
  assert.equal(storage.data.size, 0);
});

test("store: only intent ids are ever stored, never anything else", () => {
  const storage = memory();
  const store = new PathStore(INTENTS, storage);
  store.optIn();
  store.record("nav.notebooks");
  store.record("A private note the person typed");
  store.record("EXP-0412");
  assert.doesNotMatch([...storage.data.values()].join(""), /private note|EXP-0412/);
});

test("store: corrupt or hostile storage never throws and never invents events", () => {
  for (const raw of ["not json", "null", "[]", '{"consent":true,"events":"x"}', '{"consent":true,"events":["delete.everything","__proto__"]}']) {
    const storage = memory();
    storage.setItem(PathStore.KEY, raw);
    const store = new PathStore(INTENTS, storage);
    assert.doesNotThrow(() => store.suggestion());
    assert.equal(store.summary().eventCount, 0, raw);
  }
});

test("store: the replay namespace is separate and never touches the real history", () => {
  const storage = memory();
  const real = new PathStore(INTENTS, storage);
  real.optIn();
  feed(real, SEQ);
  const replay = new PathStore(INTENTS, storage, true);
  feed(replay, [...SEQ, "_", ...SEQ, "_", ...SEQ]);
  assert.ok(replay.suggestion());
  assert.equal(real.summary().eventCount, 2, "the real history is untouched by the replay");
  replay.deleteAll();
  assert.equal(real.summary().eventCount, 2);
});

test("store: after two repeats it says 'seen 2 of 3, one more time', never silence", () => {
  const store = new PathStore(INTENTS, memory());
  store.optIn();
  feed(store, [...SEQ, "_", ...SEQ]);
  const summary = store.summary();
  assert.equal(store.suggestion(), null, "two is not enough for an offer");
  assert.deepEqual(summary.learning.map((item) => ({ steps: item.steps, count: item.count, needs: item.needs })), [{ steps: SEQ, count: 2, needs: 1 }]);
  feed(store, ["_", ...SEQ]);
  assert.equal(store.summary().learning.length, 0, "at three it is an offer, no longer 'on its way'");
  assert.ok(store.suggestion());
});

test("store: a single run through a path is not yet 'noticed', and nothing is noticed before opt-in", () => {
  const store = new PathStore(INTENTS, memory());
  feed(store, [...SEQ, "_", ...SEQ]);
  assert.deepEqual(store.summary().learning, [], "not opted in: nothing is learned");
  store.optIn();
  feed(store, SEQ);
  assert.deepEqual(store.summary().learning, [], "seen once is not worth mentioning");
});

test("store: 'noticed' text is only published step names, never typed text", () => {
  const store = new PathStore(INTENTS, memory());
  store.optIn();
  store.record("A private note");
  feed(store, [...SEQ, "_", ...SEQ]);
  assert.doesNotMatch(JSON.stringify(store.summary()), /private/i);
});

