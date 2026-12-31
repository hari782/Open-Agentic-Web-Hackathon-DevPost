import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../../tools/lib.mjs";

// A shell edit once re-saved UTF-8 text as Windows-1252 ("Â·" instead of "·") and added a
// BOM. It only showed up on screen. This guards every shipped source file against it.
const SKIP = new Set(["node_modules", "_reference", "runtime", "docs", "tests", "tools", ".git"]);
const EXT = new Set([".js", ".html", ".css", ".json", ".hocon"]);

/**
 * List the shipped source files of both sites (the runtime copy and generated files are
 * not ours to police).
 *
 * :param dir: A directory.
 * :return: File paths.
 */
function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.endsWith(".network.json")) {
      continue;
    }
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...files(full));
    } else if (EXT.has(path.extname(name))) {
      out.push(full);
    }
  }
  return out;
}

const sources = [...files(path.join(ROOT, "benchwise")), ...files(path.join(ROOT, "consortium-hub"))];

test("encoding: there are source files to check", () => {
  assert.ok(sources.length > 20);
});

test("encoding: no shipped file has a BOM or mojibake", () => {
  const bad = [];
  for (const file of sources) {
    const text = readFileSync(file, "utf8");
    if (text.charCodeAt(0) === 0xfeff) {
      bad.push(`${path.relative(ROOT, file)}: starts with a BOM`);
    }
    if (/[\u00c2\u00c3][\u0080-\u00bf\u00b7\u00b0\u00b5]|\u00e2\u20ac/.test(text)) {
      bad.push(`${path.relative(ROOT, file)}: mojibake (UTF-8 saved as Windows-1252)`);
    }
    if (text.includes("\\n.")) {
      bad.push(`${path.relative(ROOT, file)}: a literal backslash-n inside source (a shell append bug)`);
    }
  }
  assert.deepEqual(bad, []);
});

test("encoding: no shipped file contains a key-shaped secret", () => {
  const shapes = /(sk-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|otk_[A-Za-z0-9]{20,}|hf_[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,})/;
  const bad = sources.filter((file) => shapes.test(readFileSync(file, "utf8"))).map((file) => path.relative(ROOT, file));
  assert.deepEqual(bad, []);
});
