/**
 * Worn Paths: the detector. A desire path is the shortcut people wear into the grass
 * because the paved route is wrong. This finds the shortcuts a person keeps taking in the
 * notebook and offers to pave them.
 *
 * It is plain counting code, not AI. It sees only fixed intent ids such as "nav.notebooks"
 * (published in procedures.json "intents"), never page text or typed values. A sequence
 * becomes a candidate only when it is made entirely of published intents, so a shortcut can
 * never contain a step the site did not publish.
 *
 * Pure logic with no DOM and no storage, so every rule is unit tested.
 */
export class PathDetector {
  static MIN_LEN = 2;
  static MAX_LEN = 5;
  static THRESHOLD = 3;
  static MAX_RUNS = 60;

  /**
   * :param intents: The published intents map: {"nav.notebooks": {target}, ...}.
   */
  constructor(intents) {
    this.intents = intents || {};
  }

  /**
   * Whether an event name is a published intent.
   *
   * :param name: The event name.
   * :return: True when it can take part in a shortcut.
   */
  known(name) {
    return typeof name === "string" && Object.hasOwn(this.intents, name);
  }

  /**
   * Split the recorded events into runs. A run is a stretch of known intents with nothing
   * unknown in between. Unknown events end a run, so noise can never be glued into a path.
   *
   * :param events: The recorded event names, oldest first.
   * :return: A list of runs, each a list of intent names.
   */
  runs(events) {
    const runs = [];
    let current = [];
    for (const name of events.slice(-PathDetector.MAX_RUNS * PathDetector.MAX_LEN)) {
      if (this.known(name)) {
        current.push(name);
      } else {
        if (current.length) {
          runs.push(current);
        }
        current = [];
      }
    }
    if (current.length) {
      runs.push(current);
    }
    return runs;
  }

  /**
   * Find sequences repeated at least THRESHOLD times, longest and most repeated first.
   *
   * A sequence is counted once per place it starts, with overlapping starts of the same
   * sequence in one run counted once, so "A,B,A,B,A,B" does not inflate "A,B".
   *
   * :param events: The recorded event names, oldest first.
   * :return: [{steps, count}] best first. Sequences inside a longer qualifying one are dropped.
   */
  candidates(events) {
    const counts = new Map();
    for (const run of this.runs(events)) {
      const seenInRun = new Map();
      for (let length = PathDetector.MIN_LEN; length <= PathDetector.MAX_LEN; length += 1) {
        for (let start = 0; start + length <= run.length; start += 1) {
          const key = run.slice(start, start + length).join(">");
          const last = seenInRun.get(key);
          if (last === undefined || start >= last + length) {
            counts.set(key, (counts.get(key) || 0) + 1);
            seenInRun.set(key, start);
          }
        }
      }
    }
    const found = [...counts.entries()]
      .filter(([, count]) => count >= PathDetector.THRESHOLD)
      .map(([key, count]) => ({ steps: key.split(">"), count }));
    return PathDetector.dropInner(found).sort((a, b) => b.steps.length - a.steps.length || b.count - a.count);
  }

  /**
   * Sequences that are on their way: seen at least twice but not yet enough times to be offered.
   * This is what lets the page say "seen 2 of 3" instead of looking as if nothing is happening.
   * The longest, most repeated one comes first.
   *
   * :param events: The recorded event names, oldest first.
   * :return: [{steps, count, needs}] best first, where needs is how many more repeats are wanted.
   */
  nearly(events) {
    const counts = new Map();
    for (const run of this.runs(events)) {
      const seenInRun = new Map();
      for (let length = PathDetector.MIN_LEN; length <= PathDetector.MAX_LEN; length += 1) {
        for (let start = 0; start + length <= run.length; start += 1) {
          const key = run.slice(start, start + length).join(">");
          const last = seenInRun.get(key);
          if (last === undefined || start >= last + length) {
            counts.set(key, (counts.get(key) || 0) + 1);
            seenInRun.set(key, start);
          }
        }
      }
    }
    const found = [...counts.entries()]
      .filter(([, count]) => count >= 2 && count < PathDetector.THRESHOLD)
      .map(([key, count]) => ({ steps: key.split(">"), count, needs: PathDetector.THRESHOLD - count }));
    return PathDetector.dropInner(found).sort((a, b) => b.steps.length - a.steps.length || b.count - a.count);
  }

  /**
   * Drop a sequence that sits inside a longer one that was repeated as often.
   *
   * :param found: The qualifying sequences.
   * :return: The sequences worth offering.
   */
  static dropInner(found) {
    const wrap = (steps) => `>${steps.join(">")}>`;
    return found.filter((item) => !found.some((other) => other !== item
      && other.steps.length > item.steps.length
      && other.count >= item.count
      && wrap(other.steps).includes(wrap(item.steps))));
  }
}
