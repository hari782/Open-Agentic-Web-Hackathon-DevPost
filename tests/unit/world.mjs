// Test helpers: build a real Benchwise page in jsdom, so the gate is tested against the
// actual views and not a hand-written mock.
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { BenchPage } from "../../benchwise/js/page.js";
import { NotebookStore } from "../../benchwise/js/notebook.js";
import { View } from "../../benchwise/js/view.js";
import { Gate } from "../../benchwise/handrail/resolve.js";
import { ProcedureSchema } from "../../benchwise/handrail/schema.js";

const BASE = new URL("../../benchwise/", import.meta.url);

/**
 * Load and validate the published procedures.json.
 *
 * :return: The document.
 */
export function loadProcedures() {
  const doc = JSON.parse(readFileSync(new URL("procedures.json", BASE), "utf8"));
  const check = ProcedureSchema.validate(doc);
  if (!check.ok) {
    throw new Error(`procedures.json is invalid: ${check.errors.join("; ")}`);
  }
  return doc;
}

/**
 * Build the Benchwise shell, render it from a fresh page object, and return everything a
 * test needs. The view code reads the global document, so jsdom's is installed on globalThis.
 *
 * :return: {dom, document, page, gate, doc, render}.
 */
export function makeWorld() {
  const html = readFileSync(new URL("index.html", BASE), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
  const dom = new JSDOM(html, { url: "http://127.0.0.1/", pretendToBeVisual: true });
  // jsdom has no layout engine, so it lacks scrollIntoView. Every real browser has it.
  dom.window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.CustomEvent = dom.window.CustomEvent;
  const page = new BenchPage(dom.window.document, new NotebookStore(() => "2027-01-01T00:00:00.000Z"));
  const doc = loadProcedures();
  const gate = new Gate({ doc, root: dom.window.document, getPersona: () => page.getState().persona, layout: false });
  page.onChange(() => render());
  /**
   * Redraw the page from its state.
   */
  function render() {
    const state = page.getState();
    const root = dom.window.document.querySelector("#screen");
    root.innerHTML = View.screen(state, page);
    View.renderNav(state);
    View.renderPersona(state);
  }
  render();
  return { dom, document: dom.window.document, page, gate, doc, render };
}
