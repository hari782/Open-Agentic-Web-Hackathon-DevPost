// Shared setup for the Hub's connected-sites browser tests. Three origins: the Hub
// (localhost:8081), Benchwise (127.0.0.1:8080) and LabTrack ([::1]:8082). These ports are what
// the LOCAL build renders into the manifests, so each test file must run alone.
//
// The sites are served WITH their generated _headers (CORS and the page CSP), exactly what
// Cloudflare Pages will send. The skill's plain local server adds CORS only to the files the
// manifest names, and the Hub also reads procedures.json, which the deployed headers allow.
import { SITES } from "../../tools/lib.mjs";
import { serveWithHeaders } from "../../tools/serve-headers.mjs";
import { launch, openPage } from "./helpers.mjs";

export const BENCH = "http://127.0.0.1:8080";
export const HUB = "http://localhost:8081";
export const LAB = "http://[::1]:8082";

/**
 * Start Benchwise, the Hub, LabTrack and a browser.
 *
 * :return: {browser, stop}.
 */
export async function startTrio() {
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
 * Open the Hub and wait until its panel has finished checking the two built-in sites.
 *
 * :param browser: The browser.
 * :return: {page, errors}.
 */
export async function openHub(browser) {
  const opened = await openPage(browser, `${HUB}/`);
  await opened.page.waitForFunction(() => document.documentElement.dataset.hubpanel === "ready" && document.documentElement.dataset.hubsites === "2", { timeout: 20000 });
  return opened;
}

/**
 * Type a question, press Ask, then press the named buttons of the cards that follow.
 *
 * :param page: The puppeteer page.
 * :param question: The question.
 * :param steps: [{act, origin?}] the data-ask-act buttons to press, in order.
 */
export async function ask(page, question, steps) {
  await page.$eval("#ask-text", (node) => { node.value = ""; });
  await page.type("#ask-text", question);
  await page.click("#ask-go");
  for (const step of steps) {
    const selector = `#ask-out button[data-ask-act="${step.act}"]${step.origin ? `[data-origin="${step.origin}"]` : ""}`;
    await page.waitForSelector(selector, { timeout: 8000 });
    await page.click(selector);
  }
}

