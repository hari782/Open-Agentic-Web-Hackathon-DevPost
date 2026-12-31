// Shared setup for the cross-site tests. The Hub (localhost:8081) calls Benchwise (127.0.0.1:8080)
// and LabTrack ([::1]:8082). Three different host names, as the linking guide requires, so the
// runtime's key cookie never crosses sites. These ports are what the LOCAL build renders into the
// manifests (handrail.config.json "local"), so these tests must run one file at a time.
//
// The sites are served WITH their generated _headers (CORS and the page CSP), exactly what
// Cloudflare Pages sends. The skill's plain server adds CORS only to the files a manifest names,
// and the Hub also reads each partner's procedures.json.
import { SITES } from "../../tools/lib.mjs";
import { serveWithHeaders } from "../../tools/serve-headers.mjs";
import { launch } from "./helpers.mjs";

export const BENCH = "http://127.0.0.1:8080";
export const HUB = "http://localhost:8081";
export const LAB = "http://[::1]:8082";

/**
 * Start the three sites and a browser.
 *
 * :return: {browser, stop}.
 */
export async function startPair() {
  const servers = [
    await serveWithHeaders(SITES.benchwise, 8080, "127.0.0.1"),
    await serveWithHeaders(SITES.hub, 8081, "localhost"),
    await serveWithHeaders(SITES.labtrack, 8082, "::1"),
  ];
  const browser = await launch();
  return {
    browser,
    stop: async () => {
      await browser.close();
      for (const server of servers) {
        server.stop();
      }
    },
  };
}

/**
 * Talk to Benchwise's action bridge from a page, the way another site's runtime does.
 *
 * :param page: The puppeteer page (on the calling site).
 * :param calls: What to do: "catalog" or {execute: {name, args}}.
 * :return: The catalog names, or the action's answer.
 */
export async function viaBridge(page, calls) {
  return page.evaluate(async (bridgeUrl, request) => {
    const { ActionBridgeClient } = await import("/runtime/action-transport.js");
    const client = new ActionBridgeClient(bridgeUrl, "Benchwise");
    try {
      await client.connect();
      if (request === "catalog") {
        return (await client.request("catalog")).map((entry) => ({ name: entry.name, effect: entry.effect }));
      }
      return await client.request("execute", { name: request.name, args: request.args, requestId: `req-${Math.random()}`, slyData: {} });
    } finally {
      client.dispose();
    }
  }, `${BENCH}/bridge/action-bridge.html`, calls);
}
