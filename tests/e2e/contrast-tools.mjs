// Shared by the visual tests: runs INSIDE the page, so it must not use anything from outside.
// The contrast ratio of every visible piece of text under the given roots, with the real
// background found by walking up and layering each translucent colour.
//
// Usage: await page.evaluate(measure, ".assistant-settings, #agent-app")
// returns [{text, ratio}].
export const measure = (selector) => {
  const parse = (value) => {
    const found = value.match(/rgba?\(([^)]+)\)/);
    if (!found) return [0, 0, 0, 0];
    const parts = found[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const backgroundOf = (node) => {
    const chain = [];
    for (let current = node; current; current = current.parentElement) chain.push(current);
    let base = [255, 255, 255, 1];
    for (const current of chain.reverse()) {
      const colour = parse(getComputedStyle(current).backgroundColor);
      if (colour[3] > 0) base = over(colour, base);
    }
    return base;
  };
  const luminance = (c) => {
    const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const out = [];
  const seen = new Set();
  for (const root of document.querySelectorAll(selector)) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent.trim();
      const element = node.parentElement;
      if (!text || seen.has(element) || element.getClientRects().length === 0) continue;
      seen.add(element);
      const style = getComputedStyle(element);
      // A gradient background (a button) is judged against EACH of its colour stops: the text must
      // be readable on the worst one.
      const stops = (style.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(parse).map((stop) => over(stop, backgroundOf(element)));
      const backgrounds = stops.length ? stops : [backgroundOf(element)];
      let worst = Infinity;
      for (const background of backgrounds) {
        const a = luminance(over(parse(style.color), background));
        const b = luminance(background);
        worst = Math.min(worst, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
      out.push({ text: text.slice(0, 40), ratio: worst });
    }
  }
  return out;
};
