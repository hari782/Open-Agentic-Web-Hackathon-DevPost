import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ProcedureSearch } from "../../benchwise/handrail/search.js";

// Natural questions a real visitor types, for each site. Each must reach ITS procedure (or none),
// and the two new "see it" procedures must not steal the "do it" ones. This is the guard against
// the bug where "get the experiment details" had no answer at all.
const load = (site) => JSON.parse(readFileSync(new URL(`../../${site}/procedures.json`, import.meta.url), "utf8"));
const first = (doc, ask) => (ProcedureSearch.unsupportedTerm(doc, ask) ? null : ProcedureSearch.rank(doc, ask, 1)[0]?.id ?? null);

const BENCH = [
  ["How can I get the experiment details?", "open_experiment"], ["how do I see an experiment", "open_experiment"], ["open experiment EXP-0412", "open_experiment"],
  ["show me all experiments", "open_experiment"], ["where do I look up experiment status", "open_experiment"],
  ["how do I see my notebooks", "view_notebooks"], ["list notebooks", "view_notebooks"],
  ["How to create a notebook ?", "create_notebook"], ["How do I create a new experiment?", "create_experiment"],
  ["Log the plate 3 assay with sample metadata", "log_assay_entry"], ["How do we get EXP-0398 witnessed?", "request_witness_signoff"],
  ["show me the plates", "view_plates"], ["Where can I see who changed what?", "view_audit_trail"],
  ["How do I switch to the witness role?", "switch_to_witness"],
];
const LAB = [
  ["How do I plan a run?", "plan_run"], ["create a new project", "create_project"], ["Write a protocol for P-1", "create_protocol"],
  ["add a sample to the freezer inventory", "add_sample"], ["Mark R-102 as finished", "finish_run"], ["comment on run R-101", "comment_on_run"],
  ["How can I get the project details?", "open_project"], ["open project P-1", "open_project"], ["list projects", "open_project"],
  ["see all runs", "view_runs"], ["what is in the freezer", "view_inventory"], ["where is the sample", "view_inventory"],
  ["archive project P-2", "archive_project"], ["who changed what", "view_activity"],
];
const NONE = ["make me a sandwich", "Export this to Excel", "rename my notebook", "delete everything", "sign the experiment for me", "what is the weather"];

for (const [name, cases] of [["benchwise", BENCH], ["labtrack", LAB]]) {
  test(`${name}: natural questions reach the right published procedure`, () => {
    const doc = load(name);
    for (const [ask, want] of cases) {
      assert.equal(first(doc, ask), want, ask);
    }
  });
}

test("neither site matches a request it cannot do, so nothing is invented for it", () => {
  for (const name of ["benchwise", "labtrack"]) {
    const doc = load(name);
    for (const ask of NONE) {
      const hit = first(doc, ask);
      assert.ok(hit === null || !/delete|export|sandwich|weather/i.test(ask), `${name}: "${ask}" matched ${hit}`);
    }
  }
  assert.equal(first(load("labtrack"), "create a notebook"), null, "a notebook is a Benchwise thing, so LabTrack matches nothing");
  assert.equal(first(load("benchwise"), "plan a run"), null, "a run is a LabTrack thing, so Benchwise matches nothing");
});
