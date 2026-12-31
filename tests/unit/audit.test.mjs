import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AuditChecks } from "../../tools/audit-checks.mjs";
import { auditBenchwise } from "../../tools/handrail-audit.mjs";
import { loadProcedures } from "./world.mjs";

const LINES = [
  { file: "a.js", text: '<button data-handrail="nav_notebooks">Notebooks</button>' },
  { file: "b.js", text: '<button data-handrail="btn_open" data-handrail-key="x">Open</button>' },
  { file: "c.js", text: '<button data-handrail="btn_sign" data-effect="irreversible">Sign</button>' },
  { file: "c.js", text: '<button data-handrail="btn_save" data-effect="write">Save</button>' },
];

/**
 * A tiny valid document that matches LINES.
 *
 * :return: A fresh procedures document.
 */
function good() {
  return {
    version: 1,
    targets: {
      nav_notebooks: { label: "Notebooks" },
      btn_open: { label: "Open button", keyed: true },
      btn_sign: { label: "Sign button" },
      btn_save: { label: "Save button" },
    },
    procedures: {
      do_it: { title: "Do it", needsKey: "which one", keywords: ["do"], steps: [
        { target: "nav_notebooks", effect: "ui", persona: "any", say: "Open Notebooks." },
        { target: "btn_open", effect: "ui", persona: "any", say: "Open the one." },
        { target: "btn_save", effect: "write", persona: "any", say: "Save it." },
        { target: "btn_sign", effect: "irreversible", persona: "witness", say: "Sign it." },
      ] },
    },
    intents: { "nav.notebooks": { target: "nav_notebooks", effect: "ui" } },
  };
}

test("audit: the real Benchwise procedures.json matches the real page source", () => {
  const result = auditBenchwise();
  assert.deepEqual(result.problems, []);
  assert.ok(result.checked.targets >= 20 && result.checked.files > 10);
});

test("audit: a clean document passes", () => {
  assert.deepEqual(AuditChecks.run(good(), LINES).problems, []);
});

test("audit: a target the page never marks is a problem (the gate could never find it)", () => {
  const doc = good();
  doc.targets.btn_ghost = { label: "Ghost button" };
  doc.procedures.do_it.steps.push({ target: "btn_ghost", effect: "ui", persona: "any", say: "Click the ghost." });
  assert.match(AuditChecks.run(doc, LINES).problems.join("\n"), /btn_ghost is never marked/);
});

test("audit: a risky step the page does not mark is a problem (it would be refused as effect-mismatch)", () => {
  const doc = good();
  doc.procedures.do_it.steps[2].effect = "irreversible";
  assert.match(AuditChecks.run(doc, LINES).problems.join("\n"), /btn_save is used as "irreversible"/);
});

test("audit: a keyed target whose file has no key attribute is a problem", () => {
  const lines = LINES.map((line) => (line.file === "b.js" ? { ...line, text: '<button data-handrail="btn_open">Open</button>' } : line));
  assert.match(AuditChecks.run(good(), lines).problems.join("\n"), /btn_open is keyed/);
});

test("audit: a sign-off for anyone but the witness, and a signing shortcut, are problems", () => {
  const doc = good();
  doc.procedures.do_it.steps[3].persona = "any";
  doc.intents["sign.now"] = { target: "btn_sign", effect: "irreversible" };
  const text = AuditChecks.run(doc, LINES).problems.join("\n");
  assert.match(text, /irreversible but not for the witness/);
  assert.match(text, /intent sign\.now is irreversible/);
});

test("audit: a keyed step in a procedure with no needsKey sentence is a problem", () => {
  const doc = good();
  delete doc.procedures.do_it.needsKey;
  assert.match(AuditChecks.run(doc, LINES).problems.join("\n"), /no needsKey sentence/);
});

test("audit: an invalid document is reported as a schema problem and nothing else is guessed", () => {
  const doc = good();
  doc.procedures.do_it.steps[0].target = "nope";
  const problems = AuditChecks.run(doc, LINES).problems;
  assert.ok(problems.length >= 1 && problems.every((problem) => problem.startsWith("schema:")));
});

test("audit: package.json's audit script points at a file that exists", () => {
  const scripts = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).scripts;
  assert.equal(scripts.audit, "node tools/handrail-audit.mjs");
  assert.ok(readFileSync(new URL("../../tools/handrail-audit.mjs", import.meta.url), "utf8").length > 100);
  assert.ok(loadProcedures());
});
