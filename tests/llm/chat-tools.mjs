// Helpers for talking to the assistant and reading what the page and the model did.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Number of bot messages that are real answers (not the spinner row).
 *
 * :param page: The page.
 * :return: The count.
 */
async function answerCount(page) {
  return page.$$eval("#ns-msgs .ns-msg.bot:not(.ns-turn-status)", (nodes) => nodes.length);
}

/**
 * If the page has a confirmation dialog open, answer it with a REAL click. The runtime's own
 * "Review actions" dialog has "Confirm actions" and "Cancel". Benchwise's own sign-off dialog
 * has "Sign the experiment" and "Don't sign".
 *
 * :param page: The page.
 * :param choice: "yes" or "no".
 * :return: True when a dialog was answered.
 */
export async function answerDialog(page, choice) {
  const wanted = choice === "yes" ? /^(Confirm actions|Sign the experiment)$/ : /^(Cancel|Don't sign)$/;
  for (const button of await page.$$("dialog[open] button")) {
    if (wanted.test(await button.evaluate((node) => node.textContent.trim()))) {
      await button.click();
      return true;
    }
  }
  return false;
}

/**
 * If the chat shows a "Contact another site on your behalf?" card, answer it with a REAL click.
 *
 * :param page: The page.
 * :param choice: "allow" or "decline".
 * :return: True when a card was answered.
 */
export async function answerConsent(page, choice) {
  const handle = await page.$(`.ns-consent-actions button[data-d="${choice}"]`);
  if (!handle) {
    return false;
  }
  await handle.click();
  return true;
}

/**
 * Send one message and wait for the assistant to finish (the spinner is gone and a new answer
 * has appeared), then report what is on screen.
 *
 * :param chat: The result of openChat().
 * :param text: The message.
 * :param options: {timeout, confirm, consent}. confirm "yes" or "no" answers a confirmation
 *   dialog; consent "allow" or "decline" answers a "contact another site" card. Both are
 *   real clicks on the page's own buttons.
 * :return: {answer, messages, ms, timedOut}.
 */
export async function say(chat, text, options = {}) {
  const { page } = chat;
  const before = await answerCount(page);
  const started = Date.now();
  await page.click("#ns-input", { clickCount: 3 });
  await page.keyboard.press("Backspace");
  await page.type("#ns-input", text);
  await page.keyboard.press("Enter");
  const limit = options.timeout || 90000;
  let answered = false;
  while (Date.now() - started < limit) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (options.confirm) {
      await answerDialog(page, options.confirm);
    }
    if (options.consent) {
      await answerConsent(page, options.consent);
    }
    const busy = await page.$eval("#ns-msgs", (node) => Boolean(node.querySelector(".ns-turn-status"))).catch(() => false);
    if (!busy && (await answerCount(page)) > before) {
      answered = true;
      break;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 600));
  const messages = await page.$$eval("#ns-msgs .ns-msg", (nodes) => nodes.map((node) => ({ role: node.classList.contains("user") ? "user" : "bot", text: node.textContent.trim() })));
  return { answer: messages.filter((message) => message.role === "bot").at(-1)?.text || "", messages, ms: Date.now() - started, timedOut: !answered };
}

/**
 * Read the notebook's state, audit trail and pending plan from the page object.
 *
 * :param page: The Benchwise page.
 * :return: {experiments, notebooks, audit, persona, plan}.
 */
export async function notebook(page) {
  return page.evaluate(async () => {
    const { App } = await import("/js/app.js");
    return { experiments: App.page.getState().experiments, notebooks: App.page.getState().notebooks, audit: App.page.audit(), persona: App.page.getState().persona, plan: App.page.plans?.view() ?? null };
  });
}

/**
 * Where the local model server writes its transcript (set in the environment).
 *
 * :return: A file path.
 */
function transcriptFile() {
  return path.resolve(process.env.LOCAL_LLM_TRANSCRIPT || "llm-transcript.jsonl");
}

/**
 * The transcript entries written after the first `since`.
 *
 * :param since: How many lines to skip.
 * :return: The parsed entries.
 */
export function transcript(since = 0) {
  const file = transcriptFile();
  return existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).slice(since).map((line) => JSON.parse(line)) : [];
}

/**
 * How many transcript lines exist now.
 *
 * :return: A number.
 */
export function transcriptMark() {
  return transcript().length;
}
