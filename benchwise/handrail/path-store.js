import { PathDetector } from "./paths.js";

/**
 * Worn Paths storage and consent.
 *
 * Nothing is recorded until the person opts in. What is recorded is only a fixed intent id
 * (never page text, never typed values), kept in localStorage in the person's own browser.
 * They can see what was learned, dismiss a shortcut, turn it off for good ("Never"), or
 * delete everything. A separate namespace holds the labelled replay demo, so a demo can
 * never be mistaken for, or mixed into, a person's real history.
 */
export class PathStore {
  static KEY = "handrail.wornpaths.v1";
  static REPLAY_KEY = "handrail.wornpaths.replay.v1";
  static MAX_EVENTS = 300;

  /**
   * :param intents: The published intents map.
   * :param storage: A localStorage-like object (getItem, setItem, removeItem).
   * :param replay: True to use the separate replay namespace.
   */
  constructor(intents, storage, replay = false) {
    this.detector = new PathDetector(intents);
    this.storage = storage;
    this.key = replay ? PathStore.REPLAY_KEY : PathStore.KEY;
    this.replay = replay;
  }

  /**
   * Read the stored record, tolerating anything unexpected in storage.
   *
   * :return: {consent, events, dismissed, never}.
   */
  load() {
    const fresh = { consent: this.replay, events: [], dismissed: [], never: false };
    try {
      const raw = this.storage.getItem(this.key);
      const data = raw ? JSON.parse(raw) : null;
      if (!data || typeof data !== "object") {
        return fresh;
      }
      return {
        consent: data.consent === true || this.replay,
        events: Array.isArray(data.events) ? data.events.filter((name) => name === "_" || this.detector.known(name)).slice(-PathStore.MAX_EVENTS) : [],
        dismissed: Array.isArray(data.dismissed) ? data.dismissed.filter((key) => typeof key === "string").slice(-50) : [],
        never: data.never === true,
      };
    } catch {
      return fresh;
    }
  }

  /**
   * Save the record.
   *
   * :param data: The record.
   */
  save(data) {
    try {
      this.storage.setItem(this.key, JSON.stringify(data));
    } catch {
      // Storage full or blocked: learning silently stops, the page keeps working.
    }
  }

  /**
   * The person agrees to be learned from. Nothing was recorded before this.
   *
   * :return: {ok: true}.
   */
  optIn() {
    const data = this.load();
    data.consent = true;
    data.never = false;
    this.save(data);
    return { ok: true };
  }

  /**
   * Whether learning is on.
   *
   * :return: True when the person opted in and has not said Never.
   */
  active() {
    const data = this.load();
    return data.consent && !data.never;
  }

  /**
   * Record one intent, but only if learning is on and the intent is published.
   *
   * :param name: The intent id.
   * :return: True when it was recorded.
   */
  record(name) {
    if (!this.detector.known(name)) {
      return false;
    }
    const data = this.load();
    if (!data.consent || data.never) {
      return false;
    }
    data.events.push(name);
    data.events = data.events.slice(-PathStore.MAX_EVENTS);
    this.save(data);
    return true;
  }

  /**
   * Record a break in the person's flow (they did something that is not an intent), so
   * unrelated clicks never get glued into a path.
   *
   * :return: True when a break was recorded.
   */
  breakRun() {
    const data = this.load();
    if (!data.consent || data.never || data.events.at(-1) === "_") {
      return false;
    }
    data.events.push("_");
    data.events = data.events.slice(-PathStore.MAX_EVENTS);
    this.save(data);
    return true;
  }

  /**
   * The first repeated sequence the person has not dismissed.
   *
   * :return: {steps, count, key} or null.
   */
  suggestion() {
    const data = this.load();
    if (!data.consent || data.never) {
      return null;
    }
    const events = data.events.map((name) => (this.detector.known(name) ? name : "_"));
    for (const candidate of this.detector.candidates(events)) {
      const key = candidate.steps.join(">");
      if (!data.dismissed.includes(key)) {
        return { steps: candidate.steps, count: candidate.count, key };
      }
    }
    return null;
  }

  /**
   * "Not now": hide this shortcut for good, but keep learning.
   *
   * :param key: The shortcut's key.
   * :return: {ok: true}.
   */
  dismiss(key) {
    const data = this.load();
    if (!data.dismissed.includes(key)) {
      data.dismissed.push(key);
    }
    this.save(data);
    return { ok: true };
  }

  /**
   * "Never": turn learning off and forget what was learned.
   *
   * :return: {ok: true}.
   */
  never() {
    this.save({ consent: false, events: [], dismissed: [], never: true });
    return { ok: true };
  }

  /**
   * Delete everything this store ever kept.
   *
   * :return: {ok: true}.
   */
  deleteAll() {
    this.storage.removeItem(this.key);
    return { ok: true };
  }

  /**
   * What has been learned, for the "what I learned" panel.
   *
   * :return: {consent, never, eventCount, shortcuts: [{steps, count}]}.
   */
  summary() {
    const data = this.load();
    const events = data.events.map((name) => (this.detector.known(name) ? name : "_"));
    const live = data.consent && !data.never;
    return {
      consent: data.consent,
      never: data.never,
      eventCount: data.events.filter((name) => name !== "_").length,
      shortcuts: live ? this.detector.candidates(events).map((item) => ({ steps: item.steps, count: item.count })) : [],
      learning: live ? this.detector.nearly(events).slice(0, 2).map((item) => ({ steps: item.steps, count: item.count, needs: item.needs })) : [],
      dismissed: data.dismissed.length,
    };
  }
}
