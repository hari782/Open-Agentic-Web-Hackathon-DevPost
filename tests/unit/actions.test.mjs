import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkSchema, validateData } from "../../benchwise/runtime/actions.js";
import { registerActions as benchwiseRegister } from "../../benchwise/site-actions.js";
import { registerActions as hubRegister } from "../../consortium-hub/site-actions.js";
import { App } from "../../benchwise/js/app.js";

/**
 * Collect the action definitions a site registers.
 *
 * :param register: The site's registerActions function.
 * :return: A map of action name to definition.
 */
function collect(register) {
  const defs = new Map();
  register({ register: (definition) => defs.set(definition.name, definition) });
  return defs;
}

/**
 * Read a JSON file from the repo.
 *
 * :param relative: Path from the repo root.
 * :return: The parsed JSON.
 */
function json(relative) {
  return JSON.parse(readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8"));
}

for (const [site, register] of [["benchwise", benchwiseRegister], ["consortium-hub", hubRegister]]) {
  test(`${site}: every action schema passes the runtime's own checkSchema`, () => {
    const defs = collect(register);
    assert.ok(defs.size > 0);
    for (const def of defs.values()) {
      assert.doesNotThrow(() => checkSchema(def.inputSchema), `schema of ${def.name}`);
      assert.ok(["read", "write", "irreversible"].includes(def.effect), `effect of ${def.name}`);
      assert.equal(def.inputSchema.additionalProperties, false, `${def.name} must reject extra fields`);
    }
  });

  test(`${site}: registered actions match the manifest's agentTools and the HOCON tools`, () => {
    const defs = collect(register);
    const manifest = json(`${site}/agent-manifest.json`);
    assert.deepEqual([...defs.keys()].sort(), [...manifest.actions.agentTools].sort());
    const network = json(`${site}/${manifest.networks[0].name}.network.json`);
    const front = network.tools.find((tool) => tool.name === manifest.networks[0].front_man);
    assert.ok(front, "front_man is an agent");
    for (const name of defs.keys()) {
      assert.ok(front.tools.includes(`website_${name}`), `front agent lists website_${name}`);
    }
  });
}

test("benchwise: honest effects (read, write, irreversible)", () => {
  const defs = collect(benchwiseRegister);
  assert.equal(defs.get("get_state").effect, "read");
  assert.equal(defs.get("log_entry").effect, "write");
  assert.equal(defs.get("request_signoff").effect, "irreversible");
});

test("benchwise: no action accepts a persona argument (a model cannot claim to be the witness)", () => {
  const defs = collect(benchwiseRegister);
  for (const def of defs.values()) {
    assert.ok(!("persona" in def.inputSchema.properties), `${def.name} has no persona property`);
  }
  const signOff = defs.get("request_signoff");
  assert.throws(
    () => validateData(signOff.inputSchema, { experimentId: "EXP-0398", expectedVersion: 5, persona: "witness" }),
    /Unexpected/,
  );
});

test("benchwise: request_signoff through the action is refused while the page is on the scientist", () => {
  App.page.resetDemo();
  const defs = collect(benchwiseRegister);
  const result = defs.get("request_signoff").execute({ experimentId: "EXP-0398", expectedVersion: 5 });
  assert.equal(result.ok, false);
  assert.equal(App.page.getState().experiments.find((e) => e.id === "EXP-0398").status, "awaiting_witness");
});

test("benchwise: actions and buttons share one state, and the audit shows who acted", () => {
  App.page.resetDemo();
  const defs = collect(benchwiseRegister);
  const logged = defs.get("log_entry").execute({ experimentId: "EXP-0412", plate: 3, readout: 400 });
  assert.equal(logged.ok, true);
  assert.equal(App.page.getState().experiments[0].entries.length, 3);
  assert.equal(App.page.store.audit().at(-1).via, "agent");
  App.page.setPersona("witness");
  const signed = defs.get("request_signoff").execute({ experimentId: "EXP-0398", expectedVersion: 5 });
  assert.equal(signed.ok, true);
  App.page.resetDemo();
});

test("benchwise: get_state returns plain copies", () => {
  const state = collect(benchwiseRegister).get("get_state").execute({});
  state.experiments.length = 0;
  assert.equal(App.page.getState().experiments.length, 3);
});
