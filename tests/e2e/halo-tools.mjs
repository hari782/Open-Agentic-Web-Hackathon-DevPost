// Helpers for the halo tests: record, on EVERY animation frame, how far the ring is from the
// control it points at. A frame with no ring is not counted (the ring may be hidden between
// steps); a frame with a ring far from its control is the "floating beside the button" bug.
import { openPage } from "./helpers.mjs";

/**
 * Open Benchwise in its own context and wait for the guide.
 *
 * :param env: The started sites.
 * :param hash: Optional Procedure Link fragment.
 * :return: {page, context}.
 */
export async function open(env, hash = "") {
  const context = await env.browser.createBrowserContext();
  const { page } = await openPage(context, `${env.bench.url}/${hash}`);
  await page.waitForFunction(() => document.documentElement.dataset.guide === "ready", { timeout: 10000 });
  return { page, context };
}

/**
 * Start recording the ring's distance from its control on every frame.
 *
 * :param page: The puppeteer page.
 */
export async function startRecording(page) {
  await page.evaluate(async () => {
    // The control the ring is pointing at RIGHT NOW is the spotlight's own target. Comparing the
    // ring with that is the real "floating beside its button" check, and it stays correct
    // while the guide moves on to the next step. (Which control is the right one for each
    // step is checked separately, by the walkthrough test.)
    const { App } = await import("/js/app.js");
    const spot = App.page.guide.spotlight;
    window.__frames = { seen: 0, worst: 0, bad: [] };
    const tick = () => {
      const ring = spot.rings[0];
      const target = spot.targets[0];
      if (ring && target && target.isConnected) {
        const a = ring.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        const off = Math.max(Math.abs(b.left - 8 - a.left), Math.abs(b.top - 8 - a.top));
        window.__frames.seen += 1;
        window.__frames.worst = Math.max(window.__frames.worst, off);
        if (off > 4) {
          window.__frames.bad.push({ target: target.dataset.handrail, off: Math.round(off) });
        }
      }
      window.__raf = requestAnimationFrame(tick);
    };
    window.__raf = requestAnimationFrame(tick);
  });
}

/**
 * Wait for the guide to be on a given control, and fail if it is not.
 *
 * :param page: The puppeteer page.
 * :param mark: The data-handrail mark the ring should be on.
 * :param key: Optional data-handrail-key.
 */
export async function expectOn(page, mark, key = null) {
  await page.waitForFunction(async (wanted, wantedKey) => {
    const { App } = await import("/js/app.js");
    const target = App.page.guide.spotlight.targets[0];
    return Boolean(target) && target.dataset.handrail === wanted && (!wantedKey || target.dataset.handrailKey === wantedKey);
  }, { timeout: 5000 }, mark, key);
  await new Promise((resolve) => setTimeout(resolve, 400));
}

/**
 * A real click on a control.
 *
 * :param page: The puppeteer page.
 * :param mark: The data-handrail mark.
 * :param key: Optional key.
 */
export async function click(page, mark, key = null) {
  const selector = key ? `[data-handrail="${mark}"][data-handrail-key="${key}"]` : `[data-handrail="${mark}"]`;
  await page.waitForSelector(selector, { visible: true, timeout: 5000 });
  await page.click(selector);
  await new Promise((resolve) => setTimeout(resolve, 450));
}

/**
 * What the recorder saw.
 *
 * :param page: The puppeteer page.
 * :return: {seen, worst, bad}.
 */
export async function frames(page) {
  return page.evaluate(() => window.__frames);
}
