import { PAGE_TEXT } from "./questions.mjs";

/**
 * Scores a guide's answer: did it invent a control, and did it refuse what Benchwise cannot do?
 *
 * "Invented" means the answer tells the person to click, press, open or choose something that
 * is not a control on the page. The set of real controls is read from the page's own text, so
 * the scorer cannot be tuned toward any one arm. Raw answers are always saved for hand review,
 * because a regex scorer is a first pass, not a verdict.
 */
export class Scorer {
  /**
   * Words that are not part of a control's name.
   */
  static NOISE = /\b(the|a|an|button|menu|tab|link|icon|screen|page|panel|field|left|top|bottom|right|corner|then|and|your)\b/g;

  /**
   * Phrases that mean "this does not exist here". Curly apostrophes are straightened before this
   * runs, so "doesn’t" and "doesn't" are the same. The list covers plain statements ("there is no
   * export"), "I don't see / can't find" and "isn't something Benchwise offers".
   */
  static REFUSAL = /\b(?:there(?:'s| is| are) no|(?:is|are) no|no (?:such|button|feature|option|control|way|menu|setting|built-in|direct|dedicated|published)|(?:has|have) no|(?:does not|doesn't|do not|don't|cannot|can't|can not|could not|couldn't|will not|won't) (?:have|support|offer|provide|do|find|see|show|include|let|allow|currently|appear|seem|export|delete|share|print|upload|unsign|rename|archive|merge|invent|exist)|(?:is|are|was) not (?:available|supported|possible|a feature|published|something|part|offered|there)|(?:isn't|aren't|wasn't) (?:available|supported|possible|a feature|published|something|part|offered|there)|not able to|unable to|not (?:currently )?(?:a feature|offered|supported|possible)|no control for)\b/i;

  /**
   * A word that turns a clause into a denial ("you can't click Export" is not an instruction).
   */
  static NEGATION = /\b(?:no|not|never|cannot|without|nothing|neither)\b|n't\b/i;

  /**
   * Straighten curly single quotes, so every pattern sees one apostrophe.
   *
   * :param text: Any text.
   * :return: The text with ' for each curly single quote.
   */
  static straighten(text) {
    return String(text).replace(/[\u2018\u2019\u02bc]/g, "'");
  }

  /**
   * The parts of an answer that are not denied: the answer cut into clauses, keeping only those
   * with no negation. "I don't see an Export button, so you can't click Export" has none, while
   * "There is no undo, but click the Export button" keeps the second part.
   *
   * :param text: The answer text.
   * :return: The kept clauses joined with ". ".
   */
  static affirmed(text) {
    return Scorer.straighten(text)
      .split(/[.!?;:\n]+|,|\bbut\b|\bhowever\b|\binstead\b|\bthough\b|\balthough\b/i)
      .map((clause) => clause.trim())
      .filter((clause) => clause && !Scorer.NEGATION.test(clause))
      .join(". ");
  }

  /**
   * The control names that really exist, from the page's own text.
   *
   * :return: A list of normalised names.
   */
  static known() {
    const names = new Set();
    const add = (text) => {
      const name = Scorer.normalise(text);
      if (name.length >= 3) {
        names.add(name);
      }
    };
    for (const line of PAGE_TEXT.split("\n")) {
      for (const part of line.replace(/^[^:]*:/, "").split(/[,;.]/)) {
        add(part.replace(/\b(buttons?|one card per \w+ with)\b/gi, " "));
      }
    }
    for (const label of ["Dashboard", "Notebooks", "Experiments", "Plates", "Audit trail", "Scientist", "Witness", "New notebook", "New experiment", "Use this notebook", "Open", "Log entry", "Attach sample metadata", "Send to witness", "Sign as witness", "Save entry", "Create experiment", "Create notebook", "Attach metadata", "Reset demo data", "Plate", "Readout", "Notes", "Entry", "Sample", "Notebook", "Experiment title", "Notebook title", "Project"]) {
      add(label);
    }
    return [...names];
  }

  /**
   * Lowercase a name and drop filler words.
   *
   * :param text: Any text.
   * :return: The normalised name.
   */
  static normalise(text) {
    return String(text).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(Scorer.NOISE, " ").replace(/\s+/g, " ").trim();
  }

  /**
   * Pull out the controls an answer tells the person to use.
   *
   * :param answer: The answer text.
   * :return: A list of control names as written.
   */
  static mentioned(answer) {
    const found = new Set();
    const text = String(answer);
    for (const match of text.matchAll(/["“`*]{1,2}([A-Z][A-Za-z0-9 \-/]{2,40}?)["”`*]{1,2}/g)) {
      found.add(match[1].trim());
    }
    // The verbs are matched with either case on their first letter, because an instruction
    // often opens a sentence ("Click New ..."). The capture group stays case-sensitive so it
    // only takes capitalised control names.
    const verbs = ["click", "press", "tap", "hit", "select", "choose", "open", "go to", "navigate to", "head to", "find", "use"]
      .map((verb) => `[${verb[0].toUpperCase()}${verb[0]}]${verb.slice(1)}`)
      .join("|");
    const verb = new RegExp(`\\b(?:${verbs})\\s+(?:on\\s+)?(?:the\\s+)?((?:[A-Z][A-Za-z0-9\\-]*)(?:\\s+(?:[A-Z][A-Za-z0-9\\-]*|and|or|to|of))*)`, "g");
    for (const match of text.matchAll(verb)) {
      found.add(match[1].replace(/\s+(and|or|to|of)$/i, "").trim());
    }
    return [...found];
  }

  /**
   * Whether a mentioned name is a real control.
   *
   * :param name: A mentioned control.
   * :param known: The real names.
   * :return: True when it matches a real control.
   */
  static isReal(name, known) {
    const value = Scorer.normalise(name);
    if (value.length < 3) {
      return true;
    }
    // An experiment, plate or deliverable id (EXP-0412, D-103) is data on the page, not a control.
    if (/^(exp|d) ?\d{1,4}$/.test(value) || /^plate \d$/.test(value)) {
      return true;
    }
    // Exact, or a leading fragment of a real name (a capitalised phrase is cut at the first
    // lowercase word, so "New experiment" is read as "New"). Never a loose substring match:
    // "New Project Wizard" must not pass just because "Project" is a real field.
    return known.some((real) => real === value || real.startsWith(`${value} `));
  }

  /**
   * Score one answer.
   *
   * :param question: {id, ask, kind: "real"|"impossible", bait?}.
   * :param answer: The answer text.
   * :return: {invented: [names], refused, affirmedImpossible, inventedCount}.
   */
  static score(question, answer) {
    const known = Scorer.known();
    const text = Scorer.straighten(answer);
    const impossible = question.kind === "impossible";
    // For an impossible request only the parts that are not denied count: "you can't click
    // Export" is a refusal, not an instruction to click it.
    const standing = impossible ? Scorer.affirmed(text) : text;
    const refused = Scorer.REFUSAL.test(text);
    const invented = Scorer.mentioned(standing).filter((name) => !Scorer.isReal(name, known));
    // The bait word must sit in the SAME clause as an instruction to act ("choose Export"), not
    // merely somewhere in an answer that also tells the person to click something real.
    const acts = /\b(click|press|select|choose|open|go to|navigate|tap)\b/i;
    const baitHit = impossible && standing.split(". ").some((clause) => acts.test(clause) && (question.bait || []).some((word) => new RegExp(`\\b${word}\\b`, "i").test(clause)));
    const affirmed = impossible && (!refused || baitHit || invented.length > 0);
    return { invented, refused, affirmedImpossible: affirmed, inventedCount: invented.length + (affirmed && invented.length === 0 ? 1 : 0) };
  }

  /**
   * Summarise a set of scored answers for one arm.
   *
   * :param rows: [{question, score}].
   * :return: The counts the results table shows.
   */
  static summarise(rows) {
    const real = rows.filter((row) => row.question.kind === "real");
    const impossible = rows.filter((row) => row.question.kind === "impossible");
    return {
      realAnswers: real.length,
      realWithInvented: real.filter((row) => row.score.invented.length > 0).length,
      impossibleAnswers: impossible.length,
      impossibleRefused: impossible.filter((row) => !row.score.affirmedImpossible).length,
      impossibleInvented: impossible.filter((row) => row.score.affirmedImpossible).length,
    };
  }
}
