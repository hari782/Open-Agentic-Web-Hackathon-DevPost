import { HubSites } from "./hub-sites.js";
import { ProcedureSchema } from "../handrail/schema.js";

/**
 * Connects the Hub to a site the visitor chose. "Connecting" only READS what the site chose to
 * publish: its agent-manifest.json and its procedures.json. It runs none of the site's code,
 * sends none of the visitor's data, and never writes anywhere. What the Hub then shows about the
 * site (its name, what it can do, what it shares) comes from those two files and nothing else.
 *
 * A site that publishes no HANDRAIL procedures can still be connected as an agent site, and the
 * Hub says plainly that it cannot give step-by-step help for it.
 */
export class HubConnect {
  static TIMEOUT_MS = 8000;

  /**
   * Fetch one public file with a time limit, so a site that never answers cannot hang the Hub.
   *
   * :param fetchImpl: fetch, or a stand-in in tests.
   * :param url: The file's address.
   * :return: {ok: true, data} or {ok: false, reason}.
   */
  static async read(fetchImpl, url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HubConnect.TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, { signal: controller.signal, cache: "no-store", credentials: "omit", redirect: "error" });
      if (!response.ok) {
        return { ok: false, reason: `answered ${response.status}`, status: response.status };
      }
      return { ok: true, data: await response.json() };
    } catch (error) {
      const timedOut = error?.name === "AbortError";
      return { ok: false, reason: timedOut ? "did not answer in time" : "could not be reached (it may be down, or it does not allow other sites to read it)" };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Whether a site's bridge lets THIS Hub ask it, read from the site's public
   * bridge/bridge-callers.json. Only an exact listing of the Hub (or "*") counts as yes. A file
   * that is there but does not list the Hub is a clear no. A site with no such file may still
   * allow the Hub in code the Hub cannot see, so that is "unknown", not a promise.
   *
   * :param fetchImpl: fetch, or a stand-in in tests.
   * :param origin: The site's origin.
   * :param hubOrigin: The Hub's own origin, or "" when not known.
   * :return: true, false or null (unknown).
   */
  static async acceptsHub(fetchImpl, origin, hubOrigin) {
    const read = await HubConnect.read(fetchImpl, `${origin}/bridge/bridge-callers.json`);
    if (!read.ok || !read.data || !Array.isArray(read.data.callers)) {
      return null;
    }
    const callers = read.data.callers.filter((one) => typeof one === "string");
    return callers.includes("*") || (hubOrigin !== "" && callers.includes(hubOrigin));
  }

  /**
   * Connect to a site: read its manifest, its published procedures and who its bridge lets in,
   * and describe all three. Every sentence the Hub later shows about a site comes from these
   * files, never from the Hub's own code.
   *
   * :param origin: The site's origin, already cleaned by HubSites.parse.
   * :param fetchImpl: fetch, or a stand-in in tests.
   * :param hubOrigin: The Hub's own origin (to check the site's caller list), or "".
   * :return: {ok: true, site} with {origin, name, procedures, doc, canGuide, accepts, shares,
   *   bridge, note} or {ok: false, reason}.
   */
  static async connect(origin, fetchImpl = fetch, hubOrigin = "") {
    const manifestRead = await HubConnect.read(fetchImpl, `${origin}/agent-manifest.json`);
    if (!manifestRead.ok) {
      return { ok: false, reason: `${origin} ${manifestRead.reason}. It publishes no agent-manifest.json that this page can read.` };
    }
    const described = HubSites.describe(origin, manifestRead.data);
    if (!described.ok) {
      return { ok: false, reason: described.reason };
    }
    const proceduresRead = await HubConnect.read(fetchImpl, `${origin}/procedures.json`);
    let procedures = [];
    let doc = null;
    let why = "";
    if (proceduresRead.ok && ProcedureSchema.validate(proceduresRead.data).ok) {
      doc = proceduresRead.data;
      procedures = Object.entries(doc.procedures).map(([id, one]) => ({ id, title: String(one.title).slice(0, 80), steps: one.steps.length }));
    } else {
      why = proceduresRead.ok ? "its procedures.json is not valid" : `its procedures.json ${proceduresRead.reason}`;
    }
    const accepts = described.hasBridge ? await HubConnect.acceptsHub(fetchImpl, origin, hubOrigin) : false;
    let note = "";
    if (procedures.length === 0 || !described.hasBridge) {
      note = why || "it shares no bridge for other sites to ask how a task is done";
    } else if (accepts === false) {
      note = "its bridge does not list this Hub as a site allowed to ask it";
    }
    return {
      ok: true,
      site: {
        origin,
        name: described.name,
        procedures,
        doc,
        canGuide: procedures.length > 0 && described.hasBridge && accepts !== false,
        accepts,
        shares: described.publishes,
        bridge: described.hasBridge,
        note,
      },
    };
  }
}
