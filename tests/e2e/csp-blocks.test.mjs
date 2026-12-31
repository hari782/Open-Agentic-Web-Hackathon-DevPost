import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startCsp } from "./csp-setup.mjs";

let env;
before(async () => { env = await startCsp(); });
after(async () => { await env?.stop(); });

test("the CSP really blocks what it should: an injected inline script and a foreign script do not run", async () => {
  const { page } = await env.open(`${env.bench.url}/`);
  const result = await page.evaluate(async () => {
    window.__pwned = false;
    const inline = document.createElement("script");
    inline.textContent = "window.__pwned = true";
    document.body.append(inline);
    const foreign = document.createElement("script");
    foreign.src = "https://evil.example/x.js";
    document.body.append(foreign);
    await new Promise((resolve) => setTimeout(resolve, 500));
    return { pwned: window.__pwned, log: window.__csp };
  });
  assert.equal(result.pwned, false, "an injected inline script must not run");
  assert.ok(result.log.some((line) => /script-src/.test(line)), "the browser reported the block");
  await page.close();
});

test("an injected inline event handler does not run either", async () => {
  const { page } = await env.open(`${env.bench.url}/`);
  const pwned = await page.evaluate(async () => {
    window.__pwned = false;
    const holder = document.createElement("div");
    holder.innerHTML = '<img src="x" onerror="window.__pwned = true">';
    document.body.append(holder);
    await new Promise((resolve) => setTimeout(resolve, 500));
    return window.__pwned;
  });
  assert.equal(pwned, false);
  await page.close();
});

test("a page cannot be framed by another site (click-jacking protection)", async () => {
  const { page } = await env.open(`${env.hub.url}/`);
  const framed = await page.evaluate(async (target) => {
    const frame = document.createElement("iframe");
    frame.src = target;
    document.body.append(frame);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      return Boolean(frame.contentDocument && frame.contentDocument.body && frame.contentDocument.body.childElementCount > 0);
    } catch {
      return false;
    }
  }, "http://127.0.0.1:8080/index.html");
  assert.equal(framed, false, "Benchwise must not render inside a frame on another site");
  await page.close();
});

test("the bridge page CAN be framed by a caller, because that is how other sites reach it", async () => {
  // Read the header from Node: the bridge page deliberately sends no CORS header, so a
  // browser fetch from another origin is (correctly) refused. Framing is what callers use.
  const response = await fetch(`${env.bench.url}/bridge/action-bridge.html`);
  assert.equal(response.status, 200);
  const csp = response.headers.get("content-security-policy");
  assert.ok(!csp || !/frame-ancestors/.test(csp), "the bridge sends no frame-ancestors policy");
  assert.equal(response.headers.get("x-frame-options"), null, "the bridge sends no X-Frame-Options");
});
