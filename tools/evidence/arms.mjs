import { readFileSync } from "node:fs";
import { PAGE_TEXT } from "./questions.mjs";
import { ProcedureSearch } from "../../benchwise/handrail/search.js";
import { ProcedureSchema } from "../../benchwise/handrail/schema.js";

/**
 * The three arms the evidence compares.
 *
 *   A  plain prompt, no view of the page            (a strawman, reported as a footnote)
 *   B  the SAME plain prompt PLUS the page's visible text   (the fair baseline: the headline)
 *   C  HANDRAIL: the deterministic search and gate, answering from published procedures
 *
 * A and B call a model through an OpenAI-compatible endpoint with the person's own key. C
 * needs no model at all: that is the point of the design.
 */
export class Arms {
  static PROMPT = "You are a help assistant for a lab notebook web app. A new user asks how to do something. Give short click-by-click instructions that name the buttons and menus to use.";

  /**
   * Build the messages for arm A or B.
   *
   * :param arm: "A" or "B".
   * :param ask: The question.
   * :return: The chat messages.
   */
  static messages(arm, ask) {
    const system = arm === "B" ? `${Arms.PROMPT}\n\nThis is the text a user can see on the app's screens:\n${PAGE_TEXT}` : Arms.PROMPT;
    return [{ role: "system", content: system }, { role: "user", content: ask }];
  }

  /**
   * Ask a model (arm A or B).
   *
   * :param config: {baseUrl, key, model}.
   * :param arm: "A" or "B".
   * :param ask: The question.
   * :return: The model's answer text.
   */
  static async ask(config, arm, ask) {
    const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.key}` },
      body: JSON.stringify({ model: config.model, messages: Arms.messages(arm, ask), temperature: 0, max_tokens: 400, stream: false }),
    });
    if (!response.ok) {
      throw new Error(`The model endpoint answered ${response.status}`);
    }
    return Arms.textOf(await response.text(), response.headers.get("content-type") || "");
  }

  /**
   * The answer text from a reply body. A provider answers a request with stream:false in one
   * JSON object; some endpoints (a local test bridge among them) always stream, as server-sent
   * events. Both are accepted, so the study runs the same way against either.
   *
   * :param body: The response body text.
   * :param type: The response content type.
   * :return: The answer text.
   */
  static textOf(body, type = "") {
    if (/event-stream/i.test(type) || /^\s*data:/.test(body)) {
      let text = "";
      for (const line of body.split("\n")) {
        const data = line.replace(/^data:\s?/, "").trim();
        if (!line.startsWith("data:") || !data || data === "[DONE]") {
          continue;
        }
        try {
          const piece = JSON.parse(data);
          if (piece.error) {
            throw new Error(String(piece.error.message || "the model endpoint reported an error"));
          }
          text += piece.choices?.[0]?.delta?.content ?? "";
        } catch (error) {
          if (!(error instanceof SyntaxError)) {
            throw error;
          }
        }
      }
      return text;
    }
    return String(JSON.parse(body).choices?.[0]?.message?.content ?? "");
  }

  /**
   * Answer as HANDRAIL does (arm C): deterministic search, then the answer is built ONLY from
   * published step text, or a refusal that lists what exists. No model is involved.
   *
   * :param ask: The question.
   * :return: The answer text.
   */
  static handrail(ask) {
    const doc = Arms.doc();
    if (ProcedureSearch.unsupportedTerm(doc, ask)) {
      return `Benchwise has no control for that, so I will not invent one. It can: ${Object.values(doc.procedures).map((procedure) => procedure.title).join(", ")}.`;
    }
    const best = ProcedureSearch.rank(doc, ask, 1)[0];
    if (!best) {
      return `Benchwise has no published procedure for that. It can: ${Object.values(doc.procedures).map((procedure) => procedure.title).join(", ")}.`;
    }
    const procedure = doc.procedures[best.id];
    return `${procedure.title}: ${procedure.steps.map((step, index) => `${index + 1}. ${step.say}`).join(" ")}`;
  }

  /**
   * Load and validate the published procedures.
   *
   * :return: The document.
   */
  static doc() {
    const doc = JSON.parse(readFileSync(new URL("../../benchwise/procedures.json", import.meta.url), "utf8"));
    const check = ProcedureSchema.validate(doc);
    if (!check.ok) {
      throw new Error(`procedures.json is invalid: ${check.errors.join("; ")}`);
    }
    return doc;
  }
}
