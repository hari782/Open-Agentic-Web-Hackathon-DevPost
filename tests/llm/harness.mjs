// Shared setup for the real-model tests. Starts both sites on their real local ports, opens a
// page and connects a local test model THROUGH THE REAL SETTINGS PANEL. It only knows an
// OpenAI-style URL, a model name and a token, all read from the environment.
import { startPair } from "../e2e/pair.mjs";

export const BENCH = "http://127.0.0.1:8080";
export const HUB = "http://localhost:8081";
export const LAB = "http://[::1]:8082";
export { startPair as start };

/**
 * Whether the local test model server is configured and answering.
 *
 * :return: {ok, reason}.
 */
export async function modelReady() {
  if (!process.env.LOCAL_LLM_TOKEN || !process.env.LOCAL_LLM_MODEL) {
    return { ok: false, reason: "LOCAL_LLM_TOKEN or LOCAL_LLM_MODEL is not set (start with node --env-file=.env)." };
  }
  try {
    const response = await fetch(`http://127.0.0.1:${process.env.LOCAL_LLM_PORT || "4010"}/v1/models`);
    return response.ok ? { ok: true, reason: "" } : { ok: false, reason: `the local model server answered ${response.status}` };
  } catch (error) {
    return { ok: false, reason: `the local model server is not running (${error.message})` };
  }
}

/**
 * Open one site in its own browser context, connect the model through the settings panel and
 * wait until the chat is ready.
 *
 * :param browser: The puppeteer browser.
 * :param origin: BENCH or HUB.
 * :param options: {hash}.
 * :return: {page, context, log, errors, close}.
 */
export async function openChat(browser, origin, options = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  const log = { requests: [], responses: [] };
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }
    // Chrome's text for a failed request has no address, so it is added here (see e2e/helpers).
    const where = /Failed to load resource/.test(message.text()) ? ` [${message.location()?.url || "unknown address"}]` : "";
    errors.push(`console: ${message.text()}${where}`);
  });
  page.on("request", (request) => log.requests.push(`${request.method()} ${request.url()}`));
  page.on("response", (response) => log.responses.push(`${response.status()} ${response.url()}`));
  await page.goto(`${origin}/${options.hash || ""}`, { waitUntil: "networkidle0", timeout: 30000 });
  await page.waitForSelector("#ns-key", { timeout: 20000 });
  await page.evaluate(() => document.querySelectorAll("details").forEach((node) => { node.open = true; }));
  await page.$eval("#ns-model", (node) => { node.value = ""; });
  await page.$eval("#ns-router", (node) => { node.value = ""; });
  await page.type("#ns-key", process.env.LOCAL_LLM_TOKEN);
  await page.type("#ns-model", process.env.LOCAL_LLM_MODEL);
  await page.type("#ns-router", `http://127.0.0.1:${process.env.LOCAL_LLM_PORT || 4010}/v1`);
  // Applying a setup may reload the page; wait for that to finish, then for the chat box.
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 8000 }).catch(() => null),
    page.click("#ns-apply"),
  ]);
  await new Promise((resolve) => setTimeout(resolve, 800));
  await page.waitForSelector("#ns-input", { visible: true, timeout: 20000 });
  return { page, context, log, errors, close: () => context.close() };
}
