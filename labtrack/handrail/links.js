/**
 * Procedure Links: a URL that opens a guided task.
 *
 *   https://site.example/#handrail=log_assay_entry&key=EXP-0412
 *
 * HTML made documents linkable. This makes tasks linkable. A link carries only a published
 * procedure id and an optional key. It never carries a selector, a step list or any
 * instruction text, so opening one can only start a walkthrough that the site's own gate
 * then checks against the live page, step by step.
 *
 * Link text is UNTRUSTED input (it can come from another site's agent), so every part is
 * validated here before anything is shown or run. Pure functions, no DOM.
 */
export class ProcedureLinks {
  static PARAM = "handrail";
  static ID = /^[a-z][a-z0-9_]{1,40}$/;
  static KEY = /^[A-Za-z0-9_.-]{1,40}$/;
  static MAX_LENGTH = 300;

  /**
   * Build a link to a procedure on a site.
   *
   * :param base: The site's page address, such as https://site.example/.
   * :param procedureId: A published procedure id.
   * :param key: Optional key, such as an experiment id.
   * :return: The link, or null when the id or key is not valid.
   */
  static build(base, procedureId, key = null) {
    if (!ProcedureLinks.ID.test(String(procedureId)) || (key !== null && !ProcedureLinks.KEY.test(String(key)))) {
      return null;
    }
    const url = new URL(base);
    url.search = "";
    const params = new URLSearchParams();
    params.set(ProcedureLinks.PARAM, procedureId);
    if (key !== null) {
      params.set("key", key);
    }
    url.hash = params.toString();
    return url.href;
  }

  /**
   * Read the fragment of an opened page and say whether it is a valid Procedure Link for
   * this site. A fragment with no handrail parameter is simply not a link.
   *
   * :param hash: location.hash.
   * :param doc: The validated procedures document of THIS site.
   * :return: {ok: true, procedureId, key} or {ok: false, link: false} when it is not a link,
   *   or {ok: false, link: true, reason} when it is a bad one.
   */
  static parse(hash, doc) {
    const shape = ProcedureLinks.shape(hash);
    if (!shape.ok) {
      return shape;
    }
    if (!doc || !Object.hasOwn(doc.procedures, shape.procedureId)) {
      return { ok: false, link: true, reason: `This site has no published procedure called "${shape.procedureId}".` };
    }
    return shape;
  }

  /**
   * Check only the SHAPE of a link fragment: one valid id, at most one valid key. It does not
   * know which procedures a site publishes. The receiving site's gate decides that.
   *
   * :param hash: A fragment such as "#handrail=log_assay_entry&key=EXP-0412".
   * :return: {ok: true, procedureId, key} or {ok: false, link, reason}.
   */
  static shape(hash) {
    const text = String(hash || "").replace(/^#/, "");
    if (!text.includes(`${ProcedureLinks.PARAM}=`)) {
      return { ok: false, link: false };
    }
    if (text.length > ProcedureLinks.MAX_LENGTH) {
      return { ok: false, link: true, reason: "That link is too long to be a real Procedure Link." };
    }
    const params = new URLSearchParams(text);
    const ids = params.getAll(ProcedureLinks.PARAM);
    if (ids.length !== 1 || !ProcedureLinks.ID.test(ids[0])) {
      return { ok: false, link: true, reason: "That link does not name a valid procedure." };
    }
    const keys = params.getAll("key");
    if (keys.length > 1 || (keys.length === 1 && !ProcedureLinks.KEY.test(keys[0]))) {
      return { ok: false, link: true, reason: "That link has an invalid key." };
    }
    const extra = [...params.keys()].filter((name) => name !== ProcedureLinks.PARAM && name !== "key");
    if (extra.length) {
      return { ok: false, link: true, reason: "That link carries extra parts that a Procedure Link never has." };
    }
    return { ok: true, procedureId: ids[0], key: keys.length ? keys[0] : null };
  }

  /**
   * Check a link that ANOTHER site's agent handed us, before we show it as a button. It must
   * point at the one origin we trust, carry nothing but a fragment, and be well formed.
   *
   * :param link: The link text from a partner's reply.
   * :param trustedOrigin: The only origin it may point at.
   * :return: {ok: true, url, procedureId, key} or {ok: false, reason}.
   */
  static validateForeign(link, trustedOrigin) {
    let url;
    try {
      url = new URL(String(link));
    } catch {
      return { ok: false, reason: "That is not a web address." };
    }
    if (String(link).length > ProcedureLinks.MAX_LENGTH) {
      return { ok: false, reason: "That link is too long." };
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { ok: false, reason: "Only web links are allowed." };
    }
    if (url.origin !== trustedOrigin) {
      return { ok: false, reason: `That link points to ${url.origin}, not to ${trustedOrigin}, so it was not shown.` };
    }
    if (url.username || url.password || url.search) {
      return { ok: false, reason: "That link carries extra parts that a Procedure Link never has." };
    }
    const parsed = ProcedureLinks.shape(url.hash);
    if (!parsed.ok) {
      return { ok: false, reason: parsed.reason || "That is not a Procedure Link." };
    }
    return { ok: true, url: url.href, procedureId: parsed.procedureId, key: parsed.key };
  }
}
