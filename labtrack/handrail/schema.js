/**
 * Validates a procedures.json document (the HANDRAIL convention).
 *
 * A site publishes what a person can do, step by step, as data. The model may only name a
 * procedure id and a step number, so everything a step can point at must be declared
 * here. A file that fails validation must never be served to the gate.
 *
 * Pure functions, no DOM, so the Hub and the audit tool reuse this file unchanged.
 */
export class ProcedureSchema {
  static EFFECTS = ["ui", "write", "irreversible"];
  static PERSONAS = ["any", "scientist", "witness"];
  static ID = /^[a-z][a-z0-9_]{1,40}$/;

  /**
   * Check a whole document.
   *
   * :param doc: The parsed procedures.json.
   * :return: {ok: true} or {ok: false, errors: [string]}.
   */
  static validate(doc) {
    const errors = [];
    const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
    if (!isObject(doc)) {
      return { ok: false, errors: ["The document must be an object."] };
    }
    if (doc.version !== 1) {
      errors.push("version must be 1.");
    }
    if (!isObject(doc.targets) || Object.keys(doc.targets).length === 0) {
      errors.push("targets must be a non-empty object.");
    }
    if (!isObject(doc.procedures) || Object.keys(doc.procedures).length === 0) {
      errors.push("procedures must be a non-empty object.");
    }
    if (errors.length) {
      return { ok: false, errors };
    }
    for (const [key, target] of Object.entries(doc.targets)) {
      ProcedureSchema.checkTarget(key, target, errors);
    }
    for (const [id, procedure] of Object.entries(doc.procedures)) {
      ProcedureSchema.checkProcedure(id, procedure, doc.targets, errors);
    }
    for (const [name, intent] of Object.entries(doc.intents || {})) {
      if (!isObject(intent) || !Object.hasOwn(doc.targets, intent.target)) {
        errors.push(`intent ${name} must name a declared target.`);
      } else if (!ProcedureSchema.EFFECTS.includes(intent.effect)) {
        errors.push(`intent ${name} needs an effect of ui, write or irreversible.`);
      } else if (intent.label !== undefined && (typeof intent.label !== "string" || intent.label.length < 3 || intent.label.length > 40)) {
        errors.push(`intent ${name} has a label that must be 3 to 40 characters.`);
      }
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  }

  /**
   * Check one target declaration.
   *
   * :param key: The target key (also its data-handrail mark).
   * :param target: The declaration.
   * :param errors: The list to add problems to.
   */
  static checkTarget(key, target, errors) {
    if (!ProcedureSchema.ID.test(key)) {
      errors.push(`target key "${key}" must be lowercase letters, digits and underscores.`);
    }
    if (target === null || typeof target !== "object" || typeof target.label !== "string" || target.label.length < 3) {
      errors.push(`target ${key} needs a label of at least 3 characters.`);
    }
    const reveal = target?.reveal;
    if (reveal !== undefined) {
      // A site names its own screens and panels, so this checks the SHAPE (a short lowercase
      // name), not a fixed list. The page itself refuses a screen it does not have.
      const name = /^[a-z][a-z0-9_-]{1,30}$/;
      const bad = reveal === null || typeof reveal !== "object" || !name.test(String(reveal.view)) || (reveal.panel !== undefined && !name.test(String(reveal.panel)));
      if (bad) {
        errors.push(`target ${key} has a reveal that must name a screen and, optionally, a panel (short lowercase names).`);
      }
    }
  }

  /**
   * Check one procedure and each of its steps.
   *
   * :param id: The procedure id.
   * :param procedure: The declaration.
   * :param targets: The declared targets.
   * :param errors: The list to add problems to.
   */
  static checkProcedure(id, procedure, targets, errors) {
    if (!ProcedureSchema.ID.test(id)) {
      errors.push(`procedure id "${id}" must be lowercase letters, digits and underscores.`);
    }
    if (!procedure || typeof procedure.title !== "string" || !Array.isArray(procedure.keywords) || procedure.keywords.length === 0) {
      errors.push(`procedure ${id} needs a title and at least one keyword.`);
    }
    if (!procedure || !Array.isArray(procedure.steps) || procedure.steps.length === 0) {
      errors.push(`procedure ${id} needs at least one step.`);
      return;
    }
    procedure.steps.forEach((step, index) => {
      const where = `${id} step ${index + 1}`;
      if (!step || !Object.hasOwn(targets, step.target)) {
        errors.push(`${where} names an undeclared target.`);
      }
      if (!ProcedureSchema.EFFECTS.includes(step?.effect)) {
        errors.push(`${where} needs an effect of ui, write or irreversible.`);
      }
      if (!ProcedureSchema.PERSONAS.includes(step?.persona)) {
        errors.push(`${where} needs a persona of any, scientist or witness.`);
      }
      if (typeof step?.say !== "string" || step.say.length < 5) {
        errors.push(`${where} needs a sentence to say.`);
      }
    });
  }
}
