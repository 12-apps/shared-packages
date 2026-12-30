#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { apiLog, check, failures, finish, HEAL, heal, minutesAgo } from "./lib/release-heal-selftest-harness.mjs";

/**
 * Proves scripts/release-heal.mjs starts CD for an orphan ONLY when it is safe
 * to, and at most three times per tag.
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
 *   - dispatching again after the third attempt failed turns a genuinely broken
 *     package into a CD every hour, forever, with a Slack post each time;
 *   - the kill switch and the dry run must send NOTHING, or neither can be
 *     trusted to look at production with.
 *
 * None of that shows in a green log, so the cases assert on the HTTP calls the
 * script actually made against a stub API, beside a fake `git` and `npm` that
 * answer the tag and registry reads the same way recover-orphans-selftest.mjs's do
 * (the harness is scripts/lib/release-heal-selftest-harness.mjs).
 */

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

/**
 * `count` completed heal runs for `title`, newest first; the newest is
 * FAILED_HEAL itself (20 minutes ago), each older one an hour earlier.
 *
 * @param {number} count
 * @param {{ title?: string, newestMinutesAgo?: number }} [options]
 */
function attempts(count, { title = FAILED_HEAL.display_title, newestMinutesAgo = 20 } = {}) {
  return Array.from({ length: count }, (_, i) => ({
    ...FAILED_HEAL,
    id: FAILED_HEAL.id - i,
    html_url: FAILED_HEAL.html_url.replace(/\d+$/, `${FAILED_HEAL.id - i}`),
    display_title: title,
    updated_at: minutesAgo(newestMinutesAgo + 60 * i),
  }));
}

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

// ── The loop guard: up to 3 attempts per tag, then an alert ────────────────
for (const count of [0, 1, 2]) {
  const tried = await heal({ plan: ORPHAN, scenario: { ...OLD, dispatchRuns: attempts(count) } });
  check(
    `a tag with ${count} earlier heal run(s) is dispatched for again`,
    tried.dispatches.length === 1 && /alert=false/.test(tried.outputs),
    `the owner chose up to 3 attempts per tag. API saw:\n    ${apiLog(tried)}\n    outputs: ${tried.outputs}`,
  );
}
const exhausted = await heal({ plan: ORPHAN, scenario: { ...OLD, dispatchRuns: attempts(3) } });
check(
  "a tag with 3 earlier heal runs is not dispatched for again",
  exhausted.dispatches.length === 0,
  `a genuinely broken package would otherwise start a CD every hour, forever. API saw:\n    ${apiLog(exhausted)}`,
);
check(
  "and the alert is raised, naming the tag and its newest failed run",
  /alert=true/.test(exhausted.outputs) &&
    exhausted.handedOver.split("\n").some((line) => line === `HEAL_EXHAUSTED=${TAG}=${FAILED_HEAL.html_url}`),
  `release-alert.mjs reads HEAL_EXHAUSTED; the step output gates the hourly alert.\n    outputs: ${exhausted.outputs}\n    env: ${exhausted.handedOver}`,
);
check(
  "the log says the next merge will still re-cut it",
  /next merge/i.test(exhausted.output),
  `the reader needs to know the package is not abandoned. Output:\n    ${exhausted.output}`,
);

// Not for the first time: the previous watchdog run already saw the third attempt fail.
const seenBefore = await heal({
  plan: ORPHAN,
  scenario: {
    ...OLD,
    dispatchRuns: attempts(3, { newestMinutesAgo: 90 }),
    watchdogRuns: [
      { id: 999, created_at: minutesAgo(1) },
      { id: 998, created_at: minutesAgo(61) },
    ],
  },
});
check(
  "an exhausted tag the previous watchdog run already reported does not alert again",
  seenBefore.dispatches.length === 0 && /alert=false/.test(seenBefore.outputs),
  `the hourly run alerts the FIRST time the guard trips, or Slack gets 24 posts a day.\n    outputs: ${seenBefore.outputs}`,
);

// The tag is matched as a whole token, not as a substring.
const lookalike = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, dispatchRuns: attempts(3, { title: "CD heal tenant-v1.27.10" }) },
});
check(
  "3 heal runs for tenant-v1.27.10 do not use up tenant-v1.27.1's attempts",
  lookalike.dispatches.length === 1,
  `a substring match would block a tag that never had an attempt. API saw:\n    ${apiLog(lookalike)}`,
);

// An attempt is a dispatch, whatever it concluded: a tag still orphaned after
// a green heal run is not fixed by a fourth.
const succeeded = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, dispatchRuns: attempts(3).map((run, i) => (i === 0 ? { ...run, conclusion: "success" } : run)) },
});
check(
  "a heal run that succeeded still counts as one of the tag's 3 attempts",
  succeeded.dispatches.length === 0,
  `the cap bounds the CDs one tag can start, not only the red ones. API saw:\n    ${apiLog(succeeded)}`,
);

// Two orphans, one exhausted: the other still gets its attempts.
const mixed = await heal({
  plan: { ...ORPHAN, auth: { tag: "auth-v1.22.0", versions: ["1.21.0"] } },
  scenario: { ...OLD, dispatchRuns: attempts(3) },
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
  const base = { orphans, ages: { [TAG]: 120 }, activeRuns: [], healRuns: [], minAge: 30 };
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
    "healDecision: 2 heal runs for the tag → dispatch",
    healDecision({ ...base, healRuns: attempts(2) }).dispatch.join() === TAG,
    "",
  );
  check(
    "healDecision: 3 heal runs for the tag → nothing, exhausted",
    healDecision({ ...base, healRuns: attempts(3) }).dispatch.length === 0,
    "",
  );
}

finish("release-heal.mjs dispatches CD up to 3 times per orphan, only when it is safe to");
