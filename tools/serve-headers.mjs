// A static server that applies a site's generated _headers file, so tests run against the
// SAME headers (CORS, CSP) that Cloudflare Pages will send. The skill's own serve_site.mjs
// sends CORS but not our page CSP.
//
// Usage: import { serveWithHeaders } from "./serve-headers.mjs"
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8",
};

/**
 * Parse a Netlify/Cloudflare style _headers file.
 *
 * :param text: The file text.
 * :return: [{pattern, headers: [[name, value]]}].
 */
export function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) {
      continue;
    }
    if (!/^\s/.test(raw)) {
      current = { pattern: raw.trim(), headers: [] };
      rules.push(current);
    } else if (current) {
      const index = raw.indexOf(":");
      current.headers.push([raw.slice(0, index).trim(), raw.slice(index + 1).trim()]);
    }
  }
  return rules;
}

/**
 * Whether a rule's pattern matches a request path.
 *
 * :param pattern: The _headers pattern ("/", "/a.json" or "/*").
 * :param pathname: The request path.
 * :return: True when it applies.
 */
function matches(pattern, pathname) {
  if (pattern === "/*") {
    return true;
  }
  return pattern === pathname;
}

/**
 * Serve a folder with its _headers applied.
 *
 * :param dir: The site folder (it must contain _headers).
 * :param port: The port.
 * :param host: The host to bind.
 * :return: {url, stop, seen}. seen lists every response header set, for tests.
 */
export async function serveWithHeaders(dir, port, host = "127.0.0.1") {
  const rules = parseHeaders(await readFile(path.join(dir, "_headers"), "utf8"));
  // An IPv6 address needs brackets in a URL: http://[::1]:8082/
  const label = host.includes(":") ? `[${host}]` : host;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, `http://${label}`);
    let pathname = decodeURIComponent(url.pathname);
    const file = path.join(dir, pathname === "/" ? "index.html" : pathname);
    if (!path.resolve(file).startsWith(path.resolve(dir))) {
      response.writeHead(403).end();
      return;
    }
    try {
      if (!(await stat(file)).isFile()) {
        throw new Error("not a file");
      }
      const body = await readFile(file);
      const headers = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" };
      for (const rule of rules.filter((candidate) => matches(candidate.pattern, pathname))) {
        for (const [name, value] of rule.headers) {
          headers[name] = headers[name] && name.toLowerCase() !== "content-security-policy" ? headers[name] : value;
        }
      }
      response.writeHead(200, headers).end(body);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
  await new Promise((resolve) => server.listen(port, host, resolve));
  return { url: `http://${label}:${port}`, stop: () => server.close() };
}
