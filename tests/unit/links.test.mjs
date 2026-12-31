import test from "node:test";
import assert from "node:assert/strict";
import { ProcedureLinks } from "../../benchwise/handrail/links.js";
import { loadProcedures } from "./world.mjs";

const BASE = "https://benchwise.example/";
const HUB = "https://benchwise.example";

test("links: build makes a fragment-only link with a procedure id and an optional key", () => {
  assert.equal(ProcedureLinks.build(BASE, "log_assay_entry", "EXP-0412"), "https://benchwise.example/#handrail=log_assay_entry&key=EXP-0412");
  assert.equal(ProcedureLinks.build(BASE, "create_experiment"), "https://benchwise.example/#handrail=create_experiment");
});

test("links: build refuses an invalid id or key", () => {
  assert.equal(ProcedureLinks.build(BASE, "Bad Id!"), null);
  assert.equal(ProcedureLinks.build(BASE, "ok_id", "x y"), null);
  assert.equal(ProcedureLinks.build(BASE, "ok_id", "<script>"), null);
  assert.equal(ProcedureLinks.build(BASE, "../etc"), null);
});

test("links: build drops any query string, so a link is fragment only", () => {
  assert.equal(ProcedureLinks.build("https://benchwise.example/?x=1", "create_experiment"), "https://benchwise.example/#handrail=create_experiment");
});

test("links: parse accepts a published procedure, with and without a key", () => {
  const doc = loadProcedures();
  assert.deepEqual(ProcedureLinks.parse("#handrail=log_assay_entry&key=EXP-0412", doc), { ok: true, procedureId: "log_assay_entry", key: "EXP-0412" });
  assert.deepEqual(ProcedureLinks.parse("#handrail=create_experiment", doc), { ok: true, procedureId: "create_experiment", key: null });
});

test("links: an ordinary fragment is simply not a link, and is not an error", () => {
  const doc = loadProcedures();
  for (const hash of ["", "#", "#assistant", "#app", undefined, null]) {
    assert.deepEqual(ProcedureLinks.parse(hash, doc), { ok: false, link: false }, String(hash));
  }
});

test("links: a forged link is refused with a reason", () => {
  const doc = loadProcedures();
  const bad = [
    "#handrail=delete_everything",
    "#handrail=__proto__",
    "#handrail=constructor",
    "#handrail=create_experiment&handrail=log_assay_entry",
    "#handrail=create_experiment&key=a b",
    "#handrail=create_experiment&key=" + "x".repeat(60),
    "#handrail=create_experiment&selector=button.danger",
    "#handrail=create_experiment&steps=click+sign",
    "#handrail=" + "a".repeat(400),
    "#handrail=",
    "#handrail=UPPER",
  ];
  for (const hash of bad) {
    const result = ProcedureLinks.parse(hash, doc);
    assert.equal(result.ok, false, hash);
    assert.equal(result.link, true, hash);
    assert.ok(result.reason.length > 5, hash);
  }
});

test("links: a link can only ever carry an id and a key, never a selector or steps", () => {
  const shape = ProcedureLinks.shape("#handrail=create_experiment&key=EXP-0412");
  assert.deepEqual(Object.keys(shape).sort(), ["key", "ok", "procedureId"]);
});

test("foreign: a Procedure Link to the trusted origin is accepted", () => {
  const result = ProcedureLinks.validateForeign("https://benchwise.example/#handrail=log_assay_entry&key=EXP-0412", HUB);
  assert.equal(result.ok, true);
  assert.equal(result.procedureId, "log_assay_entry");
});

test("foreign: a link to any other origin is refused, however it is dressed up", () => {
  const evil = [
    "https://evil.example/#handrail=create_experiment",
    "https://benchwise.example.evil.example/#handrail=create_experiment",
    "https://benchwise.example@evil.example/#handrail=create_experiment",
    "https://user:pass@benchwise.example/#handrail=create_experiment",
    "http://benchwise.example/#handrail=create_experiment",
    "https://benchwise.example:8443/#handrail=create_experiment",
  ];
  for (const link of evil) {
    assert.equal(ProcedureLinks.validateForeign(link, HUB).ok, false, link);
  }
});

test("foreign: javascript:, data: and malformed links are refused", () => {
  for (const link of ["javascript:alert(1)", "data:text/html,<script>1</script>", "not a url", "", "//evil.example/#handrail=x", "https://benchwise.example/?next=evil#handrail=create_experiment"]) {
    assert.equal(ProcedureLinks.validateForeign(link, HUB).ok, false, link);
  }
});

test("foreign: a link with a fragment that is not a Procedure Link is refused", () => {
  assert.equal(ProcedureLinks.validateForeign("https://benchwise.example/#assistant", HUB).ok, false);
  assert.equal(ProcedureLinks.validateForeign("https://benchwise.example/", HUB).ok, false);
});
