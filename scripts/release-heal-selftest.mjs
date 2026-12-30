#!/usr/bin/env node
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Proves scripts/release-heal.mjs starts CD for an orphan ONLY when it is safe
 * to, and at most once per tag.
 *
 * The script deletes nothing — recover-orphans.mjs inside CD stays the only
 * deleter — but what it starts is a RELEASE, unattended, every hour. Each way
 * it can be wrong is a different incident:
 *
 *   - dispatching for a tag that is merely propagating starts a CD whose
 *     recover-orphans then has to be right on its own, with the age guard as
 *     its last defence — so this script must apply the same guard first;
 *   - dispatching while a CD is already running or queued races a merge's
 *     release on main, which is the auth-v1.22.0 / PROT-82 shape;
 *   - dispatching again after the one retry failed turns a genuinely broken
 *     package into a CD every hour, forever, with a Slack post each time;
 *   - the kill switch and the dry run must send NOTHING, or neither can be
 *     trusted to look at production with.
 *
 * None of that shows in a green log, so the cases assert on the HTTP calls the
 * script actually made against a stub API, beside a fake `git` and `npm` that
 * answer the tag and registry reads the same way recover-orphans-selftest.mjs's do.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const HEAL = join(HERE, "release-heal.mjs");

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

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();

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
 * }} Scenario
 * @typedef {{ method: string, path: string, query: string, body: string }} Call
 */

/**
 * The slice of the GitHub API the script reads, answering from the scenario
 * and recording every request.
 *
 * `releases[tag]` is the Release's `published_at`; a tag absent from the map
 * has no Release (404), which the age guard must treat as old enough.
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
      calls.push({ method: `${req.method}`, path, query, body });
      const json = (status, payload) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(payload === undefined ? "" : JSON.stringify(payload));
      };
      const release = path.match(/\/releases\/tags\/(.+)$/);
      if (req.method === "GET" && release) {
        const publishedAt = (scenario.releases ?? {})[decodeURIComponent(release[1])];
        if (!publishedAt) return json(404, { message: "Not Found" });
        return json(200, { id: 1, published_at: publishedAt });
      }
      if (req.method === "GET" && path.endsWith("/actions/workflows/cd.yml/runs")) {
        if (scenario.runsStatus) return json(scenario.runsStatus, { message: "Server Error" });
        const runs = query.includes("event=workflow_dispatch")
          ? (scenario.dispatchRuns ?? [])
          : (scenario.activeRuns ?? []);
        return json(200, { total_count: runs.length, workflow_runs: runs });
      }
      if (req.method === "GET" && path.endsWith("/actions/workflows/release-watchdog.yml/runs")) {
        const runs = scenario.watchdogRuns ?? [];
        return json(200, { total_count: runs.length, workflow_runs: runs });
      }
      if (req.method === "POST" && path.endsWith("/actions/workflows/cd.yml/dispatches")) {
        return json(scenario.dispatchStatus ?? 204);
      }
      return json(404, { message: `selftest stub has no route for ${req.method} ${path}` });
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
 * @param {{ plan: Record<string, { tag?: string, versions?: string[] }>, scenario?: Scenario,
 *   env?: Record<string, string> }} input
 */
async function heal({ plan, scenario = {}, env = {} }) {
  const { root, bin, dirs } = workspace(Object.keys(plan));
  const planFile = join(root, "plan.json");
  const envFile = join(root, "github-env");
  const outputFile = join(root, "github-output");
  writeFileSync(planFile, JSON.stringify(plan));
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
        GITHUB_STEP_SUMMARY: "",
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
  };
}

const failures = [];

function check(label, passed, detail) {
  if (passed) {
    console.log(`  ok  ${label}`);
    return;
  }
  failures.push(`${label}\n    ${detail}`);
}

/** @param {{ calls: Call[] }} run */
function apiLog(run) {
  return run.calls.map((c) => `${c.method} ${c.path}${c.query ? `?${c.query}` : ""} ${c.body}`).join("\n    ");
}

// The 2026-12-30 incident, as state: tagged 1.27.1, registry stops at 1.27.0.
const TAG = "tenant-v1.27.1";
const ORPHAN = { tenant: { tag: TAG, versions: ["1.27.0"] } };
const HEALTHY = { tenant: { tag: TAG, versions: ["1.27.0", "1.27.1"] } };
const OLD = { releases: { [TAG]: minutesAgo(120) } };
const FAILED_HEAL = {
  id: 52800000001,
  status: "completed",
  conclusion: "failure",
  display_title: `CD heal ${TAG}`,
  html_url: "https://github.example/12-apps/shared-packages/actions/runs/52800000001",
  updated_at: minutesAgo(20),
};

// ── The script exists and exports its decision ─────────────────────────────
/** @type {((input: object) => { dispatch: string[] }) | null} */
let healDecision = null;
try {
  ({ healDecision } = await import(pathToFileURL(HEAL).href));
} catch (error) {
  failures.push(`scripts/release-heal.mjs can be imported\n    ${error.message}`);
}
check(
  "release-heal.mjs exports a pure healDecision",
  typeof healDecision === "function",
  "the decision must be testable without an API, a registry or a clock",
);

// ── Orphan, old, no CD running: exactly one dispatch, carrying the tag ──────
const old = await heal({ plan: ORPHAN, scenario: OLD });
const oldBody = old.dispatches[0] ? JSON.parse(old.dispatches[0].body || "{}") : {};
check(
  "an old orphan with no CD running gets exactly one CD dispatch",
  old.dispatches.length === 1,
  `expected one POST …/cd.yml/dispatches; API saw:\n    ${apiLog(old)}\n    output: ${old.output}`,
);
check(
  "the dispatch is on main and names the tag, so the loop guard can find it later",
  oldBody.ref === "main" && oldBody.inputs?.tag === TAG,
  `the run title is built from inputs.tag, and the guard reads the title. Body: ${old.dispatches[0]?.body}`,
);
check(
  "it deletes nothing itself — recover-orphans.mjs inside CD stays the only deleter",
  old.deletes.length === 0,
  `API saw:\n    ${apiLog(old)}`,
);
check("the step stays green after dispatching", old.status === 0, `exit ${old.status}; output: ${old.output}`);

// ── Younger than the age guard: leave it, it may still be propagating ───────
const young = await heal({ plan: ORPHAN, scenario: { releases: { [TAG]: minutesAgo(5) } } });
check(
  "an orphan whose Release is younger than the guard gets no dispatch",
  young.dispatches.length === 0,
  `npm serves a version minutes after accepting it (734s measured); API saw:\n    ${apiLog(young)}`,
);
const youngOverride = await heal({
  plan: ORPHAN,
  scenario: { releases: { [TAG]: minutesAgo(5) } },
  env: { RELEASE_ORPHAN_MIN_AGE_MIN: "1" },
});
check(
  "the guard reads RELEASE_ORPHAN_MIN_AGE_MIN, the same knob recover-orphans.mjs reads",
  youngOverride.dispatches.length === 1,
  `two scripts guarding one deletion with two different floors would disagree. API saw:\n    ${apiLog(youngOverride)}`,
);

// ── No Release at all counts as old enough, as in recover-orphans.mjs ───────
const noRelease = await heal({ plan: ORPHAN, scenario: { releases: {} } });
check(
  "an orphan with no GitHub Release is dispatched for",
  noRelease.dispatches.length === 1,
  `semantic-release creates the tag and the Release separately; no Release is no age to wait on. API saw:\n    ${apiLog(noRelease)}`,
);

// ── A CD that is not `completed` means nobody else may start one ────────────
for (const status of ["in_progress", "queued", "pending", "waiting"]) {
  const busy = await heal({
    plan: ORPHAN,
    scenario: {
      ...OLD,
      activeRuns: [
        { ...FAILED_HEAL, id: 7, status, conclusion: null, display_title: "CD", updated_at: minutesAgo(1) },
      ],
    },
  });
  check(
    `a CD run that is ${status} blocks the dispatch`,
    busy.dispatches.length === 0,
    `that run's recover-orphans heals the tag itself, and a second release on main races it. API saw:\n    ${apiLog(busy)}`,
  );
}

// ── The loop guard: one retry per tag, then an alert ───────────────────────
const exhausted = await heal({ plan: ORPHAN, scenario: { ...OLD, dispatchRuns: [FAILED_HEAL] } });
check(
  "a tag whose heal run already failed is not dispatched again",
  exhausted.dispatches.length === 0,
  `a genuinely broken package would otherwise start a CD every hour, forever. API saw:\n    ${apiLog(exhausted)}`,
);
check(
  "and the alert is raised, naming the tag and the failed run",
  /alert=true/.test(exhausted.outputs) &&
    exhausted.handedOver.includes(TAG) &&
    exhausted.handedOver.includes(FAILED_HEAL.html_url),
  `release-alert.mjs reads HEAL_EXHAUSTED; the step output gates the hourly alert.\n    outputs: ${exhausted.outputs}\n    env: ${exhausted.handedOver}`,
);
check(
  "the log says the next merge will still re-cut it",
  /next merge/i.test(exhausted.output),
  `the reader needs to know the package is not abandoned. Output:\n    ${exhausted.output}`,
);

// Not for the first time: the previous watchdog run already saw this failure.
const seenBefore = await heal({
  plan: ORPHAN,
  scenario: {
    ...OLD,
    dispatchRuns: [{ ...FAILED_HEAL, updated_at: minutesAgo(90) }],
    watchdogRuns: [
      { id: 999, created_at: minutesAgo(1) },
      { id: 998, created_at: minutesAgo(61) },
    ],
  },
});
check(
  "a failed heal the previous watchdog run already reported does not alert again",
  seenBefore.dispatches.length === 0 && /alert=false/.test(seenBefore.outputs),
  `the hourly run alerts the FIRST time the guard trips, or Slack gets 24 posts a day.\n    outputs: ${seenBefore.outputs}`,
);

// The tag is matched as a whole token, not as a substring.
const lookalike = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, dispatchRuns: [{ ...FAILED_HEAL, display_title: "CD heal tenant-v1.27.10" }] },
});
check(
  "a failed heal for tenant-v1.27.10 does not use up tenant-v1.27.1's retry",
  lookalike.dispatches.length === 1,
  `a substring match would block a tag that never had its retry. API saw:\n    ${apiLog(lookalike)}`,
);

// A SUCCESSFUL heal run is not a spent retry.
const succeeded = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, dispatchRuns: [{ ...FAILED_HEAL, conclusion: "success" }] },
});
check(
  "a heal run that succeeded does not count as the tag's failed retry",
  succeeded.dispatches.length === 1,
  `only a completed run whose conclusion is not success spends it. API saw:\n    ${apiLog(succeeded)}`,
);

// Two orphans, one exhausted: the other still gets its retry.
const mixed = await heal({
  plan: { ...ORPHAN, auth: { tag: "auth-v1.22.0", versions: ["1.21.0"] } },
  scenario: { ...OLD, dispatchRuns: [FAILED_HEAL] },
});
const mixedBody = mixed.dispatches[0] ? JSON.parse(mixed.dispatches[0].body || "{}") : {};
check(
  "with one tag exhausted, the dispatch carries only the other",
  mixed.dispatches.length === 1 && mixedBody.inputs?.tag === "auth-v1.22.0",
  `API saw:\n    ${apiLog(mixed)}`,
);

// ── The kill switch ─────────────────────────────────────────────────────────
const disabled = await heal({ plan: ORPHAN, scenario: OLD, env: { RELEASE_AUTO_RECOVER: "false" } });
check(
  "RELEASE_AUTO_RECOVER=false dispatches nothing",
  disabled.dispatches.length === 0 && disabled.status === 0,
  `the one switch that turns healing off must turn THIS off too. API saw:\n    ${apiLog(disabled)}`,
);
check(
  "and it still says what it found",
  disabled.output.includes(TAG),
  `Output:\n    ${disabled.output}`,
);

// ── The dry run: the decision, printed, and no POST ────────────────────────
const dry = await heal({ plan: ORPHAN, scenario: OLD, env: { RELEASE_HEAL_DRY_RUN: "true" } });
check(
  "RELEASE_HEAL_DRY_RUN=true sends no POST",
  dry.calls.every((c) => c.method === "GET"),
  `the live check runs with dry_run and must leave no publish. API saw:\n    ${apiLog(dry)}`,
);
check(
  "and prints the decision it would have acted on",
  /dry run/i.test(dry.output) && /would dispatch/i.test(dry.output) && dry.output.includes(TAG),
  `Output:\n    ${dry.output}`,
);

// ── Healthy: nothing to do, nothing asked of the Actions API ────────────────
const healthy = await heal({ plan: HEALTHY, scenario: OLD });
check(
  "a healthy repository dispatches nothing",
  healthy.dispatches.length === 0 && healthy.status === 0,
  `API saw:\n    ${apiLog(healthy)}`,
);

// ── A refused dispatch fails the step ──────────────────────────────────────
const refused = await heal({ plan: ORPHAN, scenario: { ...OLD, dispatchStatus: 403 } });
check(
  "a dispatch the API refuses fails the step instead of reporting a heal",
  refused.status !== 0 && /403/.test(refused.output),
  `a missing actions: write must show up red, not as a heal that never started. Output:\n    ${refused.output}`,
);

// ── An Actions API that cannot be read: nothing is started ────────────────
const blind = await heal({ plan: ORPHAN, scenario: { ...OLD, runsStatus: 502 } });
check(
  "when the CD runs cannot be listed, nothing is dispatched and the step goes red",
  blind.dispatches.length === 0 && blind.status !== 0,
  `"no runs" is the answer that dispatches, so an unread list must never pass for it. Output:\n    ${blind.output}`,
);

// ── The pure decision, directly ────────────────────────────────────────────
if (typeof healDecision === "function") {
  const orphans = [{ name: "@selftest/tenant", tag: TAG, version: "1.27.1" }];
  const base = { orphans, ages: { [TAG]: 120 }, activeRuns: [], failedHealRuns: [], minAge: 30 };
  check("healDecision: old, idle → dispatch the tag", healDecision(base).dispatch.join() === TAG, "");
  check(
    "healDecision: an age of null (no Release) → dispatch",
    healDecision({ ...base, ages: { [TAG]: null } }).dispatch.join() === TAG,
    "",
  );
  check(
    "healDecision: an age under minAge → nothing",
    healDecision({ ...base, ages: { [TAG]: 29 } }).dispatch.length === 0,
    "",
  );
  check(
    "healDecision: a run not completed → nothing",
    healDecision({ ...base, activeRuns: [{ ...FAILED_HEAL, status: "queued" }] }).dispatch.length === 0,
    "",
  );
  check(
    "healDecision: a failed heal for the tag → nothing",
    healDecision({ ...base, failedHealRuns: [FAILED_HEAL] }).dispatch.length === 0,
    "",
  );
}

if (failures.length > 0) {
  console.log(`\n${failures.length} failure(s):\n`);
  for (const failure of failures) console.log(`  FAIL  ${failure}\n`);
  process.exit(1);
}
console.log("\nrelease-heal.mjs dispatches CD once per orphan, only when it is safe to");
