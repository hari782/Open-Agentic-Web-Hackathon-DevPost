import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditSite } from "../../tools/handrail-audit.mjs";
import { ProcedureSchema } from "../../benchwise/handrail/schema.js";
import { ProcedureSearch } from "../../benchwise/handrail/search.js";
import { SITES } from "../../tools/lib.mjs";

const doc = JSON.parse(readFileSync(new URL("../../labtrack/procedures.json", import.meta.url), "utf8"));

test("labtrack: its procedures.json is valid and matches its page, checked by the same audit as Benchwise", () => {
  assert.deepEqual(ProcedureSchema.validate(doc), { ok: true });
  const result = auditSite(SITES.labtrack);
  assert.deepEqual(result.problems, []);
  assert.equal(result.checked.procedures, 11);
});

test("labtrack: the same words reach the right procedure, and a request it cannot do reaches none", () => {
  const cases = [
    ["How do I plan a run?", "plan_run"], ["create a new project", "create_project"], ["Write a protocol for P-1", "create_protocol"],
    ["add a sample to the freezer inventory", "add_sample"], ["comment on run R-101", "comment_on_run"], ["who changed what", "view_activity"],
    ["Mark R-102 as finished", "finish_run"],
  ];
  for (const [ask, want] of cases) {
    assert.equal(ProcedureSearch.rank(doc, ask, 1)[0]?.id, want, ask);
  }
  for (const ask of ["Export this project to my other app", "delete a project", "sign an experiment", "make me a sandwich", "create a notebook"]) {
    const found = ProcedureSearch.unsupportedTerm(doc, ask) ? null : ProcedureSearch.rank(doc, ask, 1)[0];
    assert.equal(found ?? null, null, `${ask} must not be matched to a wrong procedure`);
  }
});

test("labtrack: nothing it publishes can be irreversible, and no learned step can sign", () => {
  for (const [id, procedure] of Object.entries(doc.procedures)) {
    for (const step of procedure.steps) {
      assert.notEqual(step.effect, "irreversible", `${id} has no step that cannot be undone`);
    }
  }
  for (const intent of Object.values(doc.intents)) {
    assert.notEqual(intent.effect, "irreversible");
  }
});

test("labtrack: the guide library it ships is byte for byte the one Benchwise ships, so the two can never drift", () => {
  for (const file of ["schema.js", "links.js", "search.js", "guide.js", "walk.js", "walk-actions.js", "link-opener.js", "resolve.js", "live.js", "reveal.js", "spotlight.js", "narrate.js", "trail.js"]) {
    const bench = readFileSync(new URL(`../../benchwise/handrail/${file}`, import.meta.url), "utf8");
    const lab = readFileSync(new URL(`../../labtrack/handrail/${file}`, import.meta.url), "utf8");
    assert.equal(lab, bench, `${file} is the same in both sites`);
  }
});

test("labtrack: its bridge shares exactly one read, to exact origins only, and no write", () => {
  const source = readFileSync(new URL("../../labtrack/bridge/bridge-actions.js", import.meta.url), "utf8");
  assert.equal((source.match(/actions\.register\(/g) || []).length, 1);
  assert.match(source, /effect: "read"/);
  assert.doesNotMatch(source, /effect: "(write|irreversible)"/);
  assert.doesNotMatch(source, /callerOrigins: ?\["\*"\]|callerOrigins: ?"\*"/);
  const template = JSON.parse(readFileSync(new URL("../../labtrack/bridge/bridge-callers.json.tpl", import.meta.url), "utf8"));
  assert.deepEqual(template.callers, ["{{HUB_ORIGIN}}"]);
});
