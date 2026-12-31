// The page Content-Security-Policy for each site, shared by the _headers generator and the
// CSP end-to-end test, so what is tested is exactly what is deployed.
//
// What each directive allows, and why (found by testing against the reference runtime):
//   script-src 'self' blob:        our modules, and the runtime's sandbox-worker bundle (blob:).
//                                  No inline script and no eval-by-string is allowed.
//   style-src 'self' 'unsafe-inline'   the runtime injects its own <style> and style attributes.
//   connect-src 'self' https: ...  the visitor's own LLM provider (any https host, BYOK), a
//                                  local model server, and partner sites' public files.
//   frame-src                      only the bridge of the one partner site (Hub) or itself.
//   frame-ancestors 'none'         nobody may frame the page, so a sign-off cannot be click-jacked.
//   object-src/base-uri 'none', form-action 'self'   closes the classic injection side doors.

/**
 * Build the page CSP for one site.
 *
 * :param key: "benchwise" or "hub".
 * :param urls: {benchwise, hub} origins for the environment.
 * :return: The policy text.
 */
export function pageCsp(key, urls) {
  // Local model servers (Ollama, llamafile, LM Studio) listen on localhost or 127.0.0.1, and a
  // visitor may point the assistant at one. So these two are allowed in EVERY build, with any
  // port, over plain http because a local server has no certificate. [::1] is left out on
  // purpose: Chrome rejects an IPv6 literal as an invalid source in a CSP, so writing it only
  // makes a console warning. The bare "http:" scheme is never allowed in production.
  const loopback = "http://localhost:* http://127.0.0.1:*";
  // A local build serves LabTrack on [::1], which Chrome cannot name in a CSP, so only a build
  // whose origins are plain http (never a production one) allows the "http:" scheme.
  const plain = [urls.benchwise, urls.hub, urls.labtrack].some((origin) => String(origin).startsWith("http:"));
  const scheme = plain ? " http:" : "";
  // The Hub frames only a partner's bridge page, and only after the visitor agrees on a card.
  // A visitor can add any site by address, so the Hub may frame any https site or a local one.
  const frames = key === "hub" ? `'self' https: ${loopback}${scheme}` : "'self'";
  const parts = [
    "default-src 'self'",
    "script-src 'self' blob:",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    `connect-src 'self' https: ${loopback}${scheme}`,
    `frame-src ${frames}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ];
  return parts.join("; ");
}
