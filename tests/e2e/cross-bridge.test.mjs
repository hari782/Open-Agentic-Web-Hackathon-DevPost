import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { BENCH, HUB, LAB, startPair, viaBridge } from "./pair.mjs";
import { openPage } from "./helpers.mjs";

let pair;
before(async () => { pair = await startPair(); });
after(async () => { await pair?.stop(); });

test("the Hub's manifest names Benchwise and LabTrack as its allowed partners, and its network calls both", async () => {
  const manifest = await (await fetch(`${HUB}/agent-manifest.json`)).json();
  assert.deepEqual(manifest.allowed_peers, [BENCH, LAB]);
  assert.equal(manifest.peer_policy.mode, "closed");
  const network = await (await fetch(`${HUB}/consortium_hub.network.json`)).json();
  const front = network.tools.find((tool) => tool.name === "hub_coordinator");
  assert.ok(front.tools.includes(`${BENCH}/benchwise`), "the front agent lists Benchwise's network URL");
  assert.ok(front.tools.includes(`${LAB}/labtrack`), "and LabTrack's");
});

test("Benchwise's bridge shares exactly one read, to the Hub only, and no write", async () => {
  const callers = await (await fetch(`${BENCH}/bridge/bridge-callers.json`)).json();
  assert.deepEqual(callers.callers, [HUB]);
  assert.ok(!callers.callers.includes("*"));
  const bridge = await (await fetch(`${BENCH}/bridge/agent-manifest.json`)).json();
  assert.equal(bridge.actions.module, "./bridge-actions.js");
  const source = await (await fetch(`${BENCH}/bridge/bridge-actions.js`)).text();
  assert.equal((source.match(/actions\.register\(/g) || []).length, 1, "one shared action");
  assert.doesNotMatch(source, /effect:\s*"(write|irreversible)"/, "no write is shared");
});

test("the bridge answers the Hub's browser: only find_procedure, and a real Procedure Link", async () => {
  const { page, errors } = await openPage(pair.browser, `${HUB}/`);
  const catalog = await viaBridge(page, "catalog");
  assert.deepEqual(catalog, [{ name: "find_procedure", effect: "read" }]);
  const answer = await viaBridge(page, { name: "find_procedure", args: { request: "How do we log the ABL1 binding result and attach sample metadata for EXP-0412?" } });
  assert.equal(answer.found, true);
  assert.equal(answer.procedureId, "log_assay_entry");
  assert.match(answer.link, /^http:\/\/127\.0\.0\.1:8080\/index\.html#handrail=log_assay_entry&key=EXP-0412$/);
  assert.ok(answer.steps.length > 3);
  assert.equal(errors.filter((text) => /CORS|blocked/i.test(text)).length, 0);
  await page.close();
});

test("the bridge refuses a caller that is not on the list", async () => {
  const { page } = await openPage(pair.browser, `${BENCH}/`);
  assert.deepEqual(await viaBridge(page, "catalog"), [], "Benchwise's own origin is not a listed caller");
  await page.close();
});

test("an unsupported request gets a refusal and the list of what Benchwise can do, never a link", async () => {
  const { page } = await openPage(pair.browser, `${HUB}/`);
  const answer = await viaBridge(page, { name: "find_procedure", args: { request: "Export this experiment to my other notebook app" } });
  assert.equal(answer.found, false);
  assert.ok(!answer.link);
  assert.ok(answer.canDo.includes("Create an experiment"));
  await page.close();
});

test("an action that is not shared cannot be run through the bridge", async () => {
  const { page } = await openPage(pair.browser, `${HUB}/`);
  for (const name of ["request_signoff", "do_step", "log_entry", "propose_plan"]) {
    const outcome = await viaBridge(page, { name, args: { experimentId: "EXP-0398", expectedVersion: 5 } }).catch((error) => ({ refused: String(error.message || error) }));
    assert.ok(outcome.refused, `${name} must be refused`);
    assert.match(outcome.refused, /not exposed/i);
  }
  await page.close();
});
