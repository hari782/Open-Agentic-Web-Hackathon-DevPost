import { App } from "./app.js";
import { Guide } from "../handrail/guide.js";
import { WornPaths } from "../handrail/worn-paths.js";

/**
 * Starts Worn Paths. It needs the published intents map from procedures.json. If storage is
 * blocked (some private modes), it falls back to memory, so the page never breaks and
 * nothing is persisted.
 */
export class WornBoot {
  /**
   * Pick a storage object that works.
   *
   * :return: localStorage, or an in-memory stand-in.
   */
  static storage() {
    try {
      const probe = "handrail.probe";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return window.localStorage;
    } catch {
      const data = new Map();
      return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
    }
  }

  /**
   * Load procedures.json, build the controller and draw it.
   *
   * :return: The WornPaths, or null if procedures.json could not be loaded.
   */
  static async start() {
    const box = document.querySelector("#worn-paths");
    if (!box) {
      return null;
    }
    try {
      const doc = await Guide.load(new URL("../procedures.json", import.meta.url).href);
      const worn = new WornPaths({ page: App.page, root: document, box, doc, storage: WornBoot.storage() });
      WornBoot.worn = worn;
      worn.render();
      document.documentElement.dataset.worn = "ready";
      return worn;
    } catch (error) {
      console.error("Worn Paths could not start", error);
      return null;
    }
  }
}

await WornBoot.start();
