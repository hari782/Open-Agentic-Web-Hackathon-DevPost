// Shared helpers for the end-to-end tests: serve the sites, launch headless Chrome.
import { spawn } from "node:child_process";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { SCRIPTS, SITES, findChrome } from "../../tools/lib.mjs";

/**
 * Start the skill's static server for one site and wait until it answers.
 *
 * :param dir: The site folder.
 * :param port: The port.
 * :return: {url, stop}.
 */
export async function serveSite(dir, port) {
  const child = spawn(process.execPath, [path.join(SCRIPTS, "serve_site.mjs"), dir, "--port", String(port)], { stdio: "ignore" });
  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${url}/agent-manifest.json`);
      if (response.ok) {
        return { url: url, stop: () => child.kill() };
      }
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  child.kill();
  throw new Error(`Server on port ${port} did not start`);
}

/**
 * Launch headless Chrome.
 *
 * :return: The puppeteer browser.
 */
export async function launch() {
  const executablePath = findChrome();
  if (!executablePath) {
    throw new Error("Chrome not found. Set the CHROME environment variable.");
  }
  return puppeteer.launch({ executablePath: executablePath, headless: true, args: ["--no-sandbox", "--disable-gpu"] });
}

/**
 * Open a page and collect its console errors and uncaught exceptions.
 *
 * :param browser: The puppeteer browser.
 * :param url: The page address.
 * :param viewport: Optional {width, height}.
 * :return: {page, errors}.
 */
export async function openPage(browser, url, viewport = { width: 1280, height: 900 }) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") {
      // Chrome's text for a failed request carries no address ("Failed to load resource ... 404"),
      // so the address is added: a filter can then tolerate ONE expected miss and nothing else.
      const where = /Failed to load resource/.test(message.text()) ? ` [${message.location()?.url || "unknown address"}]` : "";
      errors.push(`console: ${message.text()}${where}`);
    }
  });
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });
  return { page, errors };
}
export { SITES };

/**
 * Console errors that are expected and harmless (documented in bundle_and_hosting.md): the
 * missing favicon, the password-field note, and ONE failed request: the runtime asks a model
 * provider's address for /agent-manifest.json to learn whether it is a published demo router,
 * and a real provider has none. Any other failed request is a real problem.
 *
 * :param errors: The collected errors.
 * :return: The errors that matter.
 */
export function real(errors) {
  return errors.filter((text) => !/Password field is not contained in a form|favicon|Failed to load resource.*\/agent-manifest\.json\]/i.test(text));
}

/**
 * Click a control by its data-handrail mark (and optional key) once it is visible.
 *
 * :param page: The puppeteer page.
 * :param mark: The data-handrail value.
 * :param key: Optional data-handrail-key.
 */
export async function press(page, mark, key = null) {
  const selector = key ? `[data-handrail="${mark}"][data-handrail-key="${key}"]` : `[data-handrail="${mark}"]`;
  await page.waitForSelector(selector, { visible: true, timeout: 5000 });
  await page.click(selector);
}

/**
 * Start both sites and a browser for a test file.
 *
 * :param ports: [benchwisePort, hubPort]. Each test file uses its own ports so files
 *   never collide.
 * :return: {browser, bench, hub, stop}.
 */
export async function startAll(ports) {
  const bench = await serveSite(SITES.benchwise, ports[0]);
  const hub = await serveSite(SITES.hub, ports[1]);
  const browser = await launch();
  return {
    browser, bench, hub,
    stop: async () => {
      await browser.close();
      bench.stop();
      hub.stop();
    },
  };
}

