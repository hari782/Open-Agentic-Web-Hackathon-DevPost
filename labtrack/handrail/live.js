/**
 * The live-page checks the gate runs: is the control there, is it the only one, can it be
 * used, does it honestly carry the effect the procedure claims.
 *
 * Controls are found by their data-handrail mark and compared in code. Text from a model
 * never reaches a selector.
 */
export class LiveChecks {
  static KEY = /^[A-Za-z0-9_.-]{1,40}$/;

  /**
   * Find the controls carrying a target's mark. A keyed target is narrowed by comparing
   * the key in code.
   *
   * :param root: The Document.
   * :param mark: The target key, which is also its data-handrail mark.
   * :param target: The target declaration.
   * :param key: The proposed key, or undefined.
   * :return: The matching elements.
   */
  static find(root, mark, target, key) {
    const given = key !== undefined && key !== null;
    // A key of the wrong shape is refused on EVERY step, even one that does not use a key,
    // so a malformed proposal is never accepted and quietly trimmed.
    if (given && (typeof key !== "string" || !LiveChecks.KEY.test(key))) {
      return [];
    }
    let found = Array.from(root.querySelectorAll(`[data-handrail="${mark}"]`));
    if (target.keyed && given) {
      found = found.filter((element) => element.dataset.handrailKey === key);
    }
    return found;
  }

  /**
   * Say why a control cannot be used right now, or return null when it can.
   *
   * :param root: The Document.
   * :param element: The control.
   * :param layout: True in a browser (also checks the control has a box).
   * :return: A short phrase, or null.
   */
  static unusable(root, element, layout) {
    if (element.disabled === true || element.getAttribute("aria-disabled") === "true") {
      return "disabled";
    }
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
      if (node.hasAttribute("hidden") || node.hasAttribute("inert")) {
        return "hidden";
      }
      const style = root.defaultView.getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") {
        return "hidden";
      }
    }
    if (layout && element.getClientRects().length === 0) {
      return "not visible";
    }
    return null;
  }
}
