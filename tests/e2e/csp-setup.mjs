// Shared setup for the CSP tests: both sites are served with their generated _headers (CORS +
// the page CSP), on the ports the LOCAL build renders into the manifests, so the Hub-to-
// Benchwise call is real and the policy under test is exactly the one that is deployed.
import { SITES } from "../../tools/lib.mjs";
import { serveWithHeaders } from "../../tools/serve-headers.mjs";
import { launch } from "./helpers.mjs";

/**
 * Start both sites with their headers, and a browser.
 *
 * :return: {bench, hub, browser, stop, open}.
 */
export async function startCsp() {
  const bench = await serveWithHeaders(SITES.benchwise, 8080, "127.0.0.1");
  const hub = await serveWithHeaders(SITES.hub, 8081, "localhost");
  const lab = await serveWithHeaders(SITES.labtrack, 8082, "::1");
  const browser = await launch();
  return {
    bench,
    hub,
    lab,
    browser,
    stop: async () => {
      await browser.close();
      bench.stop();
      hub.stop();
      lab.stop();
    },
    open: (url) => open(browser, url),
  };
}

/**
 * Open a page and record every CSP violation and console error.
 *
 * :param browser: The puppeteer browser.
 * :param url: The page address.
 * :return: {page, errors}. page.violations() returns the CSP violations seen so far.
 */
async function open(browser, url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  await page.evaluateOnNewDocument(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__csp.push(`${event.violatedDirective} blocked ${event.blockedURI || "inline"} (${event.sourceFile || ""}:${event.lineNumber || 0})`);
    });
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Password field|favicon|Refused to (load|execute|frame)|Content Security Policy|ERR_BLOCKED/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });
  page.violations = () => page.evaluate(() => window.__csp || []);
  return { page, errors };
}
