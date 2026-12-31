import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The harness behind scripts/release-heal-selftest.mjs: a fake `git` and `npm`
 * on PATH, a stub GitHub API that records every request, and the real
 * scripts/release-heal.mjs spawned against both. The cases live in the
 * selftest; this file only stages the world they run in.
 */

export const HEAL = join(dirname(fileURLToPath(import.meta.url)), "..", "release-heal.mjs");

/** A `git` that answers `tag --list <prefix>-v*` from the plan. */
const FAKE_GIT = `#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "tag" && args[1] === "--list") {
  const entry = plan[args[2].replace(/-v\\*$/, "")];
  if (entry && entry.tag) process.stdout.write(entry.tag + "\\n");
}
process.exit(0);
`;

/** An `npm view` that answers from the plan; a missing `versions` means "not on the registry". */
const FAKE_NPM = `#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "view") {
  const entry = plan[args[1].replace(/^@selftest\\//, "")];
  if (!entry || !entry.versions) process.exit(1);
  process.stdout.write(JSON.stringify(entry.versions));
}
process.exit(0);
`;

export const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();

/**
 * @typedef {{ id: number, status: string, conclusion: string | null, display_title: string,
 *   html_url: string, updated_at: string }} Run
 * @typedef {{
 *   releases?: Record<string, string | null>,
 *   activeRuns?: Run[],
 *   dispatchRuns?: Run[],
 *   watchdogRuns?: Array<{ id: number, created_at: string }>,
 *   dispatchStatus?: number,
 *   runsStatus?: number,
 *   releaseStatus?: number,
 *   watchdogStatus?: number,
 * }} Scenario
 * @typedef {{ method: string, path: string, query: string, body: string,
 *   headers: Record<string, string | string[] | undefined> }} Call
 */

/** @typedef {[number, unknown?]} Answer */

/**
 * `GET …/releases/tags/<tag>`: `releases[tag]` is the Release's `published_at`;
 * a tag absent from the map has no Release (404), which the age guard must
 * treat as old enough.
 *
 * @param {Scenario} scenario
 * @param {string} path
 * @returns {Answer | null}
 */
function releaseRoute(scenario, path) {
  const release = path.match(/\/releases\/tags\/(.+)$/);
  if (!release) return null;
  const publishedAt = (scenario.releases ?? {})[decodeURIComponent(release[1])];
  // A failed lookup whose body still carries a date: the script must not read it.
  if (scenario.releaseStatus) return [scenario.releaseStatus, { id: 1, published_at: publishedAt ?? null }];
  return publishedAt ? [200, { id: 1, published_at: publishedAt }] : [404, { message: "Not Found" }];
}

/**
 * `GET …/cd.yml/runs`: the dispatch runs when the query asks for them, the
 * active runs otherwise.
 *
 * @param {Scenario} scenario
 * @param {string} path
 * @param {string} query
 * @returns {Answer | null}
 */
function cdRunsRoute(scenario, path, query) {
  if (!path.endsWith("/actions/workflows/cd.yml/runs")) return null;
  if (scenario.runsStatus) return [scenario.runsStatus, { message: "Server Error" }];
  const runs = query.includes("event=workflow_dispatch") ? (scenario.dispatchRuns ?? []) : (scenario.activeRuns ?? []);
  return [200, { total_count: runs.length, workflow_runs: runs }];
}

/**
 * `GET …/release-watchdog.yml/runs`: the watchdog's own runs, newest first.
 *
 * @param {Scenario} scenario
 * @param {string} path
 * @returns {Answer | null}
 */
function watchdogRunsRoute(scenario, path) {
  if (!path.endsWith("/actions/workflows/release-watchdog.yml/runs")) return null;
  if (scenario.watchdogStatus) return [scenario.watchdogStatus, { message: "Server Error" }];
  const runs = scenario.watchdogRuns ?? [];
  return [200, { total_count: runs.length, workflow_runs: runs }];
}

/**
 * The answer to one request, or a 404 naming the route the stub lacks.
 *
 * @param {Scenario} scenario
 * @param {{ method: string, path: string, query: string }} request
 * @returns {Answer}
 */
function answer(scenario, { method, path, query }) {
  if (method === "GET") {
    const found = releaseRoute(scenario, path) ?? cdRunsRoute(scenario, path, query) ?? watchdogRunsRoute(scenario, path);
    if (found) return found;
  }
  if (method === "POST" && path.endsWith("/actions/workflows/cd.yml/dispatches")) {
    return [scenario.dispatchStatus ?? 204];
  }
  return [404, { message: `selftest stub has no route for ${method} ${path}` }];
}

/**
 * The slice of the GitHub API the script reads, answering from the scenario
 * and recording every request.
 *
 * @param {Scenario} scenario
 */
function githubStub(scenario) {
  /** @type {Call[]} */
  const calls = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const [path, query = ""] = `${req.url}`.split("?");
      const call = { method: `${req.method}`, path, query, body, headers: req.headers };
      calls.push(call);
      const [status, payload] = answer(scenario, call);
      res.writeHead(status, { "content-type": "application/json" });
      res.end(payload === undefined ? "" : JSON.stringify(payload));
    });
  });
  return { server, calls };
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

function workspace(packages) {
  const root = mkdtempSync(join(tmpdir(), "release-heal-selftest-"));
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

/**
 * Runs the real scripts/release-heal.mjs over a scripted git, npm and API.
 *
 * `summary: true` gives the run a GITHUB_STEP_SUMMARY file, returned as `summary`.
 *
 * @param {{ plan: Record<string, { tag?: string, versions?: string[] }>, scenario?: Scenario,
 *   env?: Record<string, string>, summary?: boolean }} input
 */
export async function heal({ plan, scenario = {}, env = {}, summary = false }) {
  const { root, bin, dirs } = workspace(Object.keys(plan));
  const planFile = join(root, "plan.json");
  const envFile = join(root, "github-env");
  const outputFile = join(root, "github-output");
  const summaryFile = join(root, "step-summary");
  writeFileSync(planFile, JSON.stringify(plan));
  if (summary) writeFileSync(summaryFile, "");
  writeFileSync(envFile, "");
  writeFileSync(outputFile, "");

  const { server, calls } = githubStub(scenario);
  const port = await listen(server);

  // `spawn`, not `spawnSync`: the stub API is served by this process, so a
  // synchronous spawn would block the loop that has to answer the child's fetch.
  const result = await new Promise((done) => {
    const child = spawn(process.execPath, [HEAL], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        PUBLISH_DIRS: dirs.join(" "),
        FAKE_PLAN: planFile,
        RELEASE_ABSENCE_RECHECK_MS: "",
        GITHUB_API_URL: `http://127.0.0.1:${port}`,
        GITHUB_SERVER_URL: "https://github.example",
        GITHUB_REPOSITORY: "12-apps/shared-packages",
        GITHUB_TOKEN: "selftest-token",
        GITHUB_RUN_ID: "999",
        GITHUB_ENV: envFile,
        GITHUB_OUTPUT: outputFile,
        GITHUB_STEP_SUMMARY: summary ? summaryFile : "",
        RELEASE_AUTO_RECOVER: "",
        RELEASE_HEAL_DRY_RUN: "",
        RELEASE_ORPHAN_MIN_AGE_MIN: "",
        ...env,
      },
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (status) => done({ status, output }));
  });
  server.close();

  const dispatches = calls.filter((c) => c.method === "POST" && c.path.endsWith("/cd.yml/dispatches"));
  return {
    ...result,
    calls,
    dispatches,
    deletes: calls.filter((c) => c.method === "DELETE"),
    handedOver: existsSync(envFile) ? readFileSync(envFile, "utf8") : "",
    outputs: existsSync(outputFile) ? readFileSync(outputFile, "utf8") : "",
    summary: summary && existsSync(summaryFile) ? readFileSync(summaryFile, "utf8") : "",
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

/** @param {{ calls: Call[] }} run */
export function apiLog(run) {
  return run.calls.map((c) => `${c.method} ${c.path}${c.query ? `?${c.query}` : ""} ${c.body}`).join("\n    ");
}

/**
 * Prints every failure and exits 1, or prints the verdict.
 *
 * @param {string} verdict
 */
export function finish(verdict) {
  if (failures.length > 0) {
    console.log(`\n${failures.length} failure(s):\n`);
    for (const failure of failures) console.log(`  FAIL  ${failure}\n`);
    process.exit(1);
  }
  console.log(`\n${verdict}`);
}
