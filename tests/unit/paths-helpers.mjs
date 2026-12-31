import { PathStore } from "../../benchwise/handrail/path-store.js";

export const INTENTS = {
  "nav.notebooks": { target: "nav_notebooks", effect: "ui" },
  "nav.experiments": { target: "nav_experiments", effect: "ui" },
  "experiment.new": { target: "btn_new_experiment", effect: "ui" },
  "entry.log": { target: "btn_log_entry", effect: "ui" },
};

export const SEQ = ["nav.notebooks", "experiment.new"];

/**
 * An in-memory stand-in for localStorage.
 *
 * :return: An object with getItem, setItem, removeItem and a data map.
 */
export function memory() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

/**
 * Feed a store a sequence of intents, as a person using the page would.
 *
 * :param store: The PathStore.
 * :param names: Intent names, with "_" for something that is not an intent.
 */
export function feed(store, names) {
  for (const name of names) {
    if (name === "_") {
      store.breakRun();
    } else {
      store.record(name);
    }
  }
}

export { PathStore };
