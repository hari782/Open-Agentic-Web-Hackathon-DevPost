import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../../tools/lib.mjs";
import { Tour } from "../../benchwise/handrail/tour.js";

/**
 * The text of a file with line endings normalised.
 *
 * :param relative: A path under the repo root.
 * :return: The text.
 */
function read(relative) {
  return readFileSync(path.join(ROOT, relative), "utf8").replace(/\r\n/g, "\n");
}

test("senior fix 1: every doc names the tour button exactly as the page labels it", () => {
  const source = read("benchwise/js/tour-boot.js");
  const label = source.match(/Take the ([a-z0-9 -]+tour)/i)?.[0];
  assert.equal(label, "Take the guided tour", "the page's real button label");
  const docs = ["README.md", ...readdirSync(path.join(ROOT, "docs")).filter((name) => name.endsWith(".md")).map((name) => `docs/${name}`)];
  const wrong = [];
  for (const file of docs) {
    for (const [index, line] of read(file).split("\n").entries()) {
      const named = [...line.matchAll(/Take the ([A-Za-z0-9 -]*?tour)/g)].map((match) => match[0]);
      if (named.some((name) => name !== label)) {
        wrong.push(`${file}:${index + 1}: ${named.join(", ")}`);
      }
      if (/60-second|60 second tour/i.test(line) && /tour/i.test(line)) {
        wrong.push(`${file}:${index + 1}: names a duration the button does not have`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test("senior fix 2: tour captions are short enough to read, and each is held long enough", () => {
  const long = Tour.SCRIPT.filter((beat) => beat.caption.split(/\s+/).length > 20).map((beat) => beat.caption.slice(0, 50));
  assert.deepEqual(long, [], "no caption is longer than 20 words");
  const tour = new Tour({ page: {}, win: {}, delay: 3800 });
  for (const beat of Tour.SCRIPT) {
    const words = beat.caption.split(/\s+/).length;
    const held = tour.hold(beat.caption);
    assert.ok(held >= Math.min(words * 300, Tour.MAX_HOLD_MS), `"${beat.caption.slice(0, 40)}" is held ${held} ms for ${words} words`);
    assert.ok(held >= 3800, "never less than the floor");
  }
  const total = Tour.SCRIPT.reduce((sum, beat) => sum + tour.hold(beat.caption), 0);
  assert.ok(total < 120000, `the whole tour stays under two minutes (${Math.round(total / 1000)} s of captions)`);
});

test("senior fix 2: a tiny delay (used by tests) is honoured exactly, and Pause holds the tour", async () => {
  const quick = new Tour({ page: {}, win: globalThis, delay: 5 });
  assert.equal(quick.hold("a very long caption with many many words in it to read"), 5);
  const tour = new Tour({ page: {}, win: globalThis, delay: 5 });
  tour.setPaused(true);
  let done = false;
  const waiting = tour.pause("x").then(() => { done = true; });
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(done, false, "a paused tour keeps waiting");
  tour.setPaused(false);
  await waiting;
  assert.equal(done, true, "and carries on once resumed");
});

test("senior fix 3: the Hub's shared library files are byte-for-byte the same as Benchwise's", () => {
  const shared = ["schema.js", "links.js", "search.js"];
  const stale = shared.filter((file) => read(`benchwise/handrail/${file}`) !== read(`consortium-hub/handrail/${file}`));
  assert.deepEqual(stale, [], "run node tools/sync-runtime.mjs: these Hub copies are out of date");
  for (const file of ["fx/fx.js", "fx.css"]) {
    assert.equal(read(`benchwise/${file}`), read(`consortium-hub/${file}`), `${file} is stale in the Hub`);
  }
});

/**
 * List every file under a folder, skipping folders that are not shipped.
 *
 * :param dir: A folder.
 * :return: File paths.
 */
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (["node_modules", "_reference", ".git", ".devllm", "owner", "runtime"].includes(name)) {
      continue;
    }
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

test("local model testing leaves nothing in shared files: no provider name, no profile, no key shape", () => {
  const bad = [];
  const words = [["bed", "rock"], ["aws", "_"], ["amazon", "aws"], ["AWS", "_PROFILE"], [".dev", "llm"]].map((parts) => parts.join("").replace(/\./g, "\\."));
  const names = new RegExp(words.join("|"), "i");
  const self = path.join("tests", "unit", "fixes.test.mjs");
  for (const file of walk(ROOT)) {
    const relative = path.relative(ROOT, file);
    if (relative === self || relative === ".env" || relative === ".gitignore" || /\.(png|zip|jpg)$/.test(relative) || relative === path.join("tools", "make-zip.mjs")) {
      continue;
    }
    if (names.test(readFileSync(file, "utf8"))) {
      bad.push(relative);
    }
  }
  assert.deepEqual(bad, []);
});
