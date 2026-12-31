// Shared setup for the LabTrack browser tests. LabTrack is served on the IPv6 loopback address
// ([::1]), a third host name next to Benchwise (127.0.0.1) and the Hub (localhost), so it is a
// third origin. The official build allows plain http only for those three local names.
import { SITES } from "../../tools/lib.mjs";
import { serveWithHeaders } from "../../tools/serve-headers.mjs";
import { launch } from "./helpers.mjs";

/**
 * Start LabTrack with its generated _headers and wait until it answers.
 *
 * :param port: The port.
 * :return: {url, stop}.
 */
export async function serveLab(port) {
  const served = await serveWithHeaders(SITES.labtrack, port, "::1");
  return { url: `http://[::1]:${port}`, stop: () => served.stop() };
}

/**
 * Start LabTrack and a browser for a test file.
 *
 * :param port: LabTrack's port.
 * :return: {browser, lab, stop}.
 */
export async function startLab(port) {
  const lab = await serveLab(port);
  const browser = await launch();
  return {
    browser, lab,
    stop: async () => {
      await browser.close();
      lab.stop();
    },
  };
}

