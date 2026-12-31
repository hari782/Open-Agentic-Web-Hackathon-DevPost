// Run the header-applying static server as its own process, so a parent that blocks (the
// gate runner waits on the conformance checker synchronously) cannot starve it.
// Usage: node tools/serve-headers-cli.mjs <site folder> <port> [host]
import { serveWithHeaders } from "./serve-headers.mjs";

const [dir, port, host] = process.argv.slice(2);
if (!dir || !port) {
  console.error("Usage: node tools/serve-headers-cli.mjs <site folder> <port> [host]");
  process.exit(2);
}
const served = await serveWithHeaders(dir, Number(port), host || "127.0.0.1");
console.log(`serving ${dir} at ${served.url}`);
process.on("SIGTERM", () => {
  served.stop();
  process.exit(0);
});
