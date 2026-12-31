// Fetch the official agentic-web repository into _reference/agentic-web at the EXACT commit
// HANDRAIL was tested against (official.pin.json). The build, the runtime copy and the
// conformance check all come from that checkout, so everyone gets the same bytes.
//
// Safe to run again: if the checkout is already at the pinned commit it does nothing; if it
// is at another commit it stops and says so, and never deletes anything you may have changed.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { OFFICIAL, ROOT } from "./lib.mjs";

/**
 * Run git and return its result without throwing.
 *
 * :param args: The git arguments.
 * :param cwd: The folder to run in.
 * :return: {ok, out}.
 */
function git(args, cwd) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { ok: result.status === 0, out: `${result.stdout || ""}${result.stderr || ""}`.trim() };
}

/**
 * Read the pin.
 *
 * :return: {repository, commit}.
 */
function readPin() {
  const pin = JSON.parse(readFileSync(path.join(ROOT, "official.pin.json"), "utf8"));
  if (!/^[0-9a-f]{40}$/.test(pin.commit)) {
    throw new Error("official.pin.json must hold a full 40-character commit id.");
  }
  return pin;
}

/**
 * Check an existing checkout against the pin.
 *
 * :param pin: The pin.
 * :return: 0 when it is the pinned commit, 1 when it is something else.
 */
function verify(pin) {
  const head = git(["rev-parse", "HEAD"], OFFICIAL);
  if (head.ok && head.out === pin.commit) {
    console.log(`Official repo already at the pinned commit ${pin.commit.slice(0, 12)}: ${OFFICIAL}`);
    return 0;
  }
  console.error(`The checkout in ${OFFICIAL} is at ${head.ok ? head.out.slice(0, 12) : "an unknown state"}, not the pinned ${pin.commit.slice(0, 12)}.`);
  console.error("Delete the _reference folder and run this again, or update official.pin.json after re-running node tools/final-check.mjs.");
  return 1;
}

/**
 * Fetch the pinned commit into a fresh folder. A shallow fetch of one commit is tried first;
 * if the server does not allow that, the full history is fetched and the commit checked out.
 *
 * :param pin: The pin.
 * :return: 0 on success, 1 on failure.
 */
function fetchPinned(pin) {
  mkdirSync(OFFICIAL, { recursive: true });
  const steps = [
    git(["init", "--quiet"], OFFICIAL),
    git(["remote", "add", "origin", pin.repository], OFFICIAL),
  ];
  if (steps.some((step) => !step.ok)) {
    console.error(steps.find((step) => !step.ok).out);
    return 1;
  }
  console.log(`Fetching ${pin.repository} at ${pin.commit.slice(0, 12)} ...`);
  let got = git(["fetch", "--depth", "1", "origin", pin.commit], OFFICIAL);
  if (!got.ok) {
    console.log("The server would not fetch one commit alone. Fetching the full history instead.");
    got = git(["fetch", "origin"], OFFICIAL);
  }
  if (!got.ok) {
    console.error(`Could not fetch the repository: ${got.out}`);
    return 1;
  }
  const checkout = git(["checkout", "--quiet", "--detach", pin.commit], OFFICIAL);
  if (!checkout.ok) {
    console.error(`Could not check out ${pin.commit}: ${checkout.out}`);
    return 1;
  }
  return verify(pin);
}

const pin = readPin();
if (existsSync(path.join(OFFICIAL, ".git"))) {
  process.exit(verify(pin));
}
if (existsSync(path.join(OFFICIAL, "skills", "agentify-website"))) {
  console.log(`Official files already present without git history: ${OFFICIAL}. Not touching them, and not checking the version.`);
  process.exit(0);
}
process.exit(fetchPinned(pin));
