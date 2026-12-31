/**
 * A deterministic keyword index over the published procedures.
 *
 * The model never searches freely. It receives only the top few candidates this index
 * returns and chooses among them. No model is involved here, so the same request always
 * gives the same ranking, and a tiny model cannot drift among many procedures.
 */
export class ProcedureSearch {
  /**
   * The lowest score that counts as a match. A request that only shares a word or two with a
   * procedure ("create a notebook" against "create an experiment" scores 1) is NOT a match: the
   * guide says it has no procedure for that, instead of showing the nearest wrong one.
   */
  static MIN_SCORE = 2;

  /**
   * Words that carry no meaning for matching.
   */
  static STOP = new Set(["a", "an", "the", "to", "do", "i", "how", "can", "my", "me", "of", "in", "on", "it", "is", "and", "for", "with", "this", "that", "please", "want", "need", "would", "like", "you", "we"]);

  /**
   * Split text into lowercase word stems.
   *
   * :param text: Any text.
   * :return: The meaningful words, lightly stemmed.
   */
  static words(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((word) => word && !ProcedureSearch.STOP.has(word))
      .map((word) => word.replace(/(ing|ed|es|s)$/, ""));
  }

  /**
   * Rank procedures for a request.
   *
   * :param doc: The validated procedures document.
   * :param request: The visitor's request in plain words.
   * :param limit: The most candidates to return.
   * :return: [{id, title, score, matched}] best first, with no zero scores.
   */
  static rank(doc, request, limit = 3) {
    const asked = new Set(ProcedureSearch.words(request));
    const lower = String(request || "").toLowerCase();
    const scored = Object.entries(doc.procedures).map(([id, procedure]) => {
      let score = 0;
      const matched = [];
      for (const keyword of procedure.keywords) {
        const parts = ProcedureSearch.words(keyword);
        if (parts.length && lower.includes(keyword.toLowerCase())) {
          score += 3 * parts.length;
          matched.push(keyword);
        } else if (parts.length && parts.every((part) => asked.has(part))) {
          score += 2 * parts.length;
          matched.push(keyword);
        } else {
          const overlap = parts.filter((part) => asked.has(part)).length;
          score += overlap * 0.5;
        }
      }
      return { id: id, title: procedure.title, score: score, matched: matched };
    });
    return scored.filter((entry) => entry.score >= ProcedureSearch.MIN_SCORE).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
  }

  /**
   * Find a word the site explicitly lists as unsupported ("export", "delete", ...).
   *
   * :param doc: The validated procedures document.
   * :param request: The visitor's request.
   * :return: The unsupported term found, or null.
   */
  static unsupportedTerm(doc, request) {
    const asked = new Set(ProcedureSearch.words(request));
    for (const term of doc.unsupported?.terms || []) {
      const stem = ProcedureSearch.words(term)[0];
      if (stem && asked.has(stem)) {
        return term;
      }
    }
    return null;
  }

  /**
   * Pull an experiment id such as EXP-0412 out of a request, if there is one.
   *
   * :param request: The visitor's request.
   * :return: The id, or null.
   */
  static experimentId(request) {
    const match = /\bEXP[-\s]?(\d{4})\b/i.exec(String(request || ""));
    return match ? `EXP-${match[1]}` : null;
  }
}
