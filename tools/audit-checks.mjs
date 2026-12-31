// The checks behind tools/handrail-audit.mjs. Pure functions over data, so a test can feed
// them a deliberately broken procedures.json and prove each one fires.
import { ProcedureSchema } from "../benchwise/handrail/schema.js";

export class AuditChecks {
  /**
   * Run every check.
   *
   * :param doc: The parsed procedures.json.
   * :param lines: [{file, text}] the source lines of the page.
   * :return: {problems: [string], notes: [string]}.
   */
  static run(doc, lines) {
    const problems = [];
    const notes = [];
    const schema = ProcedureSchema.validate(doc);
    if (!schema.ok) {
      return { problems: schema.errors.map((error) => `schema: ${error}`), notes };
    }
    const usedBy = AuditChecks.usage(doc);
    for (const [key, target] of Object.entries(doc.targets)) {
      const where = lines.filter((line) => line.text.includes(`"${key}"`) || line.text.includes(`'${key}'`));
      if (where.length === 0) {
        problems.push(`target ${key} is never marked in the page source (no data-handrail="${key}"), so the gate could never find it.`);
        continue;
      }
      if (target.keyed && !lines.some((line) => line.text.includes("data-handrail-key") && where.some((one) => one.file === line.file))) {
        problems.push(`target ${key} is keyed, but its file has no data-handrail-key.`);
      }
      for (const effect of usedBy.get(key) || []) {
        if (effect !== "ui" && !where.some((line) => line.text.includes(`data-effect="${effect}"`))) {
          problems.push(`target ${key} is used as "${effect}" by a step, but the page never marks it data-effect="${effect}", so the gate would refuse it as effect-mismatch.`);
        }
      }
      if (!usedBy.has(key)) {
        notes.push(`target ${key} is declared but no step or intent uses it.`);
      }
    }
    AuditChecks.procedures(doc, problems);
    return { problems, notes };
  }

  /**
   * Which effects each target is used with, across steps and intents.
   *
   * :param doc: The procedures document.
   * :return: A map from target key to a set of effects.
   */
  static usage(doc) {
    const map = new Map();
    const add = (key, effect) => map.set(key, (map.get(key) || new Set()).add(effect));
    for (const procedure of Object.values(doc.procedures)) {
      for (const step of procedure.steps) {
        add(step.target, step.effect);
      }
    }
    for (const intent of Object.values(doc.intents || {})) {
      add(intent.target, intent.effect);
    }
    return map;
  }

  /**
   * Check what the schema cannot: sign-off is the witness's, intents never sign, a keyed
   * procedure says what it needs.
   *
   * :param doc: The procedures document.
   * :param problems: The list to add to.
   */
  static procedures(doc, problems) {
    for (const [id, procedure] of Object.entries(doc.procedures)) {
      for (const [index, step] of procedure.steps.entries()) {
        if (step.effect === "irreversible" && step.persona !== "witness") {
          problems.push(`${id} step ${index + 1} is irreversible but not for the witness.`);
        }
        if (doc.targets[step.target].keyed && !procedure.needsKey) {
          problems.push(`${id} step ${index + 1} uses a keyed control but the procedure has no needsKey sentence.`);
        }
      }
    }
    for (const [name, intent] of Object.entries(doc.intents || {})) {
      if (intent.effect === "irreversible") {
        problems.push(`intent ${name} is irreversible: a learned shortcut must never sign.`);
      }
    }
  }
}
