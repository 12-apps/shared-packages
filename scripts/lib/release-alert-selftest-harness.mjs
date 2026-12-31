import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The harness behind scripts/release-alert-selftest.mjs: a fake `git` and `npm`
 * on PATH, a stub GitHub issues API that records every request, and the real
 * scripts/release-alert.mjs spawned against both. The cases live in the
 * selftest; this file only stages the world they run in.
 */

export const ALERT = join(dirname(fileURLToPath(import.meta.url)), "..", "release-alert.mjs");

/** Answers `git tag --list <prefix>-v* --sort=-v:refname` from the plan. */
const FAKE_GIT = `#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "tag" && args[1] === "--list") {
  const pkg = args[2].replace(/-v\\*$/, "");
  const entry = plan[pkg];
  if (entry && entry.tag) process.stdout.write(entry.tag + "\\n");
}
process.exit(0);
`;

/** Answers `npm view <name> versions --json` from the plan. */
const FAKE_NPM = `#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "view") {
  const pkg = args[1].replace(/^@selftest\\//, "");
  const entry = plan[pkg];
  if (!entry || !entry.versions) process.exit(1);
  process.stdout.write(JSON.stringify(entry.versions));
}
process.exit(0);
`;

/**
 * A GitHub issues API that records what was asked of it.
 *
 * `issues` is the state the run starts from, so a case can say "an alert is
 * already open" without having to make one first.
 */
function githubStub(issues, createStatus = 201) {
  const calls = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const path = req.url.split("?")[0];
      calls.push({ method: req.method, path, body });
      const created = { number: 42, body: `${JSON.parse(body || "{}").body ?? ""}` };
      if (req.method === "GET") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(issues));
        return;
      }
      // A repository that REFUSES issue creation. 410 is not hypothetical: it is
      // what `12-apps/shared-packages` answers today, because Issues are
      // disabled on it — so the alert channel this script is built around does
      // not exist, and every alert it has raised has been a log line.
      if (req.method === "POST" && path.endsWith("/issues") && createStatus >= 400) {
        res.writeHead(createStatus, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: "Issues has been disabled in this repository." }));
        return;
      }
      res.writeHead(req.method === "POST" ? 201 : 200, { "content-type": "application/json" });
      res.end(JSON.stringify(created));
    });
  });
  return { server, calls };
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

function workspace(packages) {
  const root = mkdtempSync(join(tmpdir(), "release-alert-selftest-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "package.json"), '{"type":"commonjs"}\n');
  for (const [name, source] of [
    ["git", FAKE_GIT],
    ["npm", FAKE_NPM],
  ]) {
    writeFileSync(join(bin, name), source);
    chmodSync(join(bin, name), 0o755);
  }
  const dirs = packages.map((pkg) => {
    const dir = join(root, pkg);
    mkdirSync(dir);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: `@selftest/${pkg}`, version: "1.0.0" }));
    return dir;
  });
  return { root, bin, dirs };
}

/** Runs the real scripts/release-alert.mjs against the stub API. */
export async function alert({ plan, issues = [], env = {}, createStatus = 201 }) {
  const { root, bin, dirs } = workspace(Object.keys(plan));
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));

  const { server, calls } = githubStub(issues, createStatus);
  const port = await listen(server);

  // `spawn`, NOT `spawnSync`. The stub API is served by this very process, so a
  // synchronous spawn blocks the event loop that would answer the child's fetch
  // — the child waits forever on a request that cannot be served until it exits.
  const result = await new Promise((done) => {
    const child = spawn(process.execPath, [ALERT], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        PUBLISH_DIRS: dirs.join(" "),
        FAKE_PLAN: planFile,
        // No waiting: the re-read schedule that rules out npm's propagation lag
        // is minutes long (lib/release-state.mjs), which is right in CI and
        // would make this suite unrunnable.
        RELEASE_ABSENCE_RECHECK_MS: "",
        GITHUB_API_URL: `http://127.0.0.1:${port}`,
        GITHUB_REPOSITORY: "12-apps/shared-packages",
        GITHUB_TOKEN: "selftest-token",
        GITHUB_RUN_ID: "31427350698",
        GITHUB_SHA: "c4471bb6c67270667a102b775beca48539906168",
        RELEASE_ALERT_WEBHOOK: "",
        TAG_FAILED: "",
        PUBLISH_WEDGED: "",
        PUBLISH_INCOMPLETE: "",
        PUBLISH_ACCEPTED: "",
        HEAL_EXHAUSTED: "",
        RELEASE_JOB_STATUS: "",
        ...env,
      },
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (status) => done({ status, output }));
  });
  server.close();

  return {
    ...result,
    calls,
    of: (method, match) => calls.filter((c) => c.method === method && c.path.includes(match)),
    // Matched on the EXACT path: `/issues` creates one, `/issues/42/comments`
    // does not, and an `includes` test counts the comment as a second issue.
    creations: calls.filter((c) => c.method === "POST" && c.path.endsWith("/issues")),
  };
}

export const failures = [];

export function check(label, passed, detail) {
  if (passed) {
    console.log(`  ok  ${label}`);
    return;
  }
  failures.push(`${label}\n    ${detail}`);
}
