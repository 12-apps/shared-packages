#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { apiLog, check, failures, finish, HEAL, heal, minutesAgo } from "./lib/release-heal-selftest-harness.mjs";

/**
 * Proves what scripts/release-heal.mjs SAYS about each decision, and the reads
 * behind them (FUT-9604). scripts/release-heal-selftest.mjs proves what it
 * does; this one proves the run's log, step summary and hand-offs tell a
 * reader which guard fired and why, because the watchdog runs unattended and
 * a guard that fires silently is indistinguishable from one that never ran.
 * Same harness, same stub API, same 2026-12-30 incident as state.
 */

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
/** Three completed heal runs for the tag, newest (FAILED_HEAL) first, an hour apart. */
const THREE_ATTEMPTS = [0, 1, 2].map((i) => ({
  ...FAILED_HEAL,
  id: FAILED_HEAL.id - i,
  html_url: FAILED_HEAL.html_url.replace(/\d+$/, `${FAILED_HEAL.id - i}`),
  updated_at: minutesAgo(20 + 60 * i),
}));

const old = await heal({ plan: ORPHAN, scenario: OLD });
const young = await heal({
  plan: ORPHAN,
  scenario: { releases: { [TAG]: minutesAgo(5) } },
});
const exhausted = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, dispatchRuns: THREE_ATTEMPTS },
});
const refused = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, dispatchStatus: 403 },
});
const blind = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, runsStatus: 502 },
});
const healthy = await heal({ plan: HEALTHY, scenario: OLD });

// ── Each decision's summary line, whole ────────────────────────────────────
check(
  "a dispatch is reported with the tags it carries",
  old.output.includes(
    `**dispatched**: CD heal ${TAG} on main — https://github.example/12-apps/shared-packages/actions/workflows/cd.yml`,
  ),
  `Output:\n    ${old.output}`,
);
check(
  "every API call is an authenticated, versioned JSON request",
  old.calls.length > 0 &&
    old.calls.every(
      (c) =>
        c.headers.accept === "application/vnd.github+json" &&
        c.headers.authorization === "Bearer selftest-token" &&
        c.headers["content-type"] === "application/json" &&
        c.headers["x-github-api-version"] === "2022-11-28",
    ),
  `without the token every read is anonymous and the dispatch is refused. Headers seen:\n    ${old.calls
    .map((c) => JSON.stringify(c.headers))
    .join("\n    ")}`,
);
check(
  "a young orphan is reported as waiting, with its age",
  young.output.includes(`**waiting**: ${TAG}'s GitHub Release is only 5m old, under the age guard`),
  `Output:\n    ${young.output}`,
);
const busyRun = {
  ...FAILED_HEAL,
  id: 7,
  status: "in_progress",
  conclusion: null,
  display_title: "CD",
  updated_at: minutesAgo(1),
};
const busyReported = await heal({
  plan: ORPHAN,
  scenario: { ...OLD, activeRuns: [busyRun] },
});
check(
  "a blocked dispatch names the running CD and stays green",
  busyReported.status === 0 &&
    busyReported.output.includes(
      `**waiting**: CD run ${busyRun.html_url} is in_progress; its recover-orphans heals the orphans itself`,
    ),
  `exit ${busyReported.status}; output:\n    ${busyReported.output}`,
);
check(
  "an exhausted tag is reported with its last run and conclusion",
  exhausted.output.includes(
    `**exhausted**: ${TAG} had its 3 automatic attempts, the last ${FAILED_HEAL.html_url} (failure); not dispatching again.`,
  ),
  `Output:\n    ${exhausted.output}`,
);
check(
  "a newly exhausted tag is an ::error:: naming the tag and its last run",
  exhausted.output.includes(
    `::error::${TAG} is still orphaned after 3 automatic attempts, the last ${FAILED_HEAL.html_url}. `,
  ),
  `Output:\n    ${exhausted.output}`,
);
check(
  "a refused dispatch is an ::error:: naming the tags and the status",
  refused.output.includes(`::error::could not start CD for ${TAG} (HTTP 403): `),
  `Output:\n    ${refused.output}`,
);
check(
  "and is summarized as stuck, never as dispatched",
  refused.output.includes(`**stuck**: CD dispatch for ${TAG} refused (HTTP 403)`) &&
    !refused.output.includes("**dispatched**"),
  `Output:\n    ${refused.output}`,
);
check(
  "an unreadable Actions API is an ::error:: saying nothing was dispatched, and why",
  blind.output.includes("::error::hourly heal dispatched nothing: could not list cd.yml runs (HTTP 502)"),
  `Output:\n    ${blind.output}`,
);

// Healthy: no API call at all, the no-alert hand-off, and its own summary line.
check(
  "a healthy repository asks nothing of the Actions API",
  healthy.calls.length === 0,
  `no orphan means no question worth an API call. API saw:\n    ${apiLog(healthy)}`,
);
check(
  "and still tells the workflow there is nothing to alert on",
  /alert=false/.test(healthy.outputs),
  `the hourly alert step reads this output. Outputs: ${healthy.outputs}`,
);
check(
  "and says so",
  healthy.output.includes("no orphaned release tags — nothing to heal"),
  `Output:\n    ${healthy.output}`,
);

// The step summary is where the watchdog's page shows the decision.
const summarized = await heal({ plan: ORPHAN, scenario: OLD, summary: true });
check(
  "the decision is written to the step summary, one bullet per line",
  summarized.summary.startsWith("### Hourly heal\n\n- **dispatched**: CD heal ") &&
    summarized.summary.includes(`CD heal ${TAG} on main`),
  `Summary:\n    ${summarized.summary}`,
);

// No token: nothing is read or started.
const noToken = await heal({
  plan: ORPHAN,
  scenario: OLD,
  env: { GITHUB_TOKEN: "" },
});
check(
  "with no GITHUB_TOKEN the heal is skipped and says so, asking nothing of the API",
  noToken.calls.length === 0 && noToken.status === 0 && noToken.output.includes("hourly heal skipped"),
  `exit ${noToken.status}; API saw:\n    ${apiLog(noToken)}\n    output: ${noToken.output}`,
);

// A Release lookup that fails is no age, whatever its body says: old enough.
const failedLookup = await heal({
  plan: ORPHAN,
  scenario: { releases: { [TAG]: minutesAgo(5) }, releaseStatus: 500 },
});
check(
  "a failed Release lookup counts as no Release, as in recover-orphans.mjs",
  failedLookup.dispatches.length === 1,
  `an error body is not a Release to read a date from. API saw:\n    ${apiLog(failedLookup)}`,
);

// ── The title and age readers, directly ────────────────────────────────────
/** @type {((title: string) => string[]) | null} */
let healTitleTags = null;
/** @type {((release: object) => number | null) | null} */
let ageMinutes = null;
try {
  ({ healTitleTags } = await import(pathToFileURL(HEAL).href));
  ({ ageMinutes } = await import(new URL("./lib/release-state.mjs", import.meta.url).href));
} catch (error) {
  failures.push(`the title and age readers can be imported\n    ${error.message}`);
}
if (typeof healTitleTags === "function") {
  check(
    "healTitleTags: a title that is not a heal run names no tag",
    healTitleTags(`Release ${TAG}`).length === 0,
    `a merge's CD run is no attempt of the heal. Got: ${JSON.stringify(healTitleTags(`Release ${TAG}`))}`,
  );
  check(
    "healTitleTags: a heal run's title names its tags",
    healTitleTags(`CD heal ${TAG},auth-v1.22.0`).join() === `${TAG},auth-v1.22.0`,
    "",
  );
}
if (typeof ageMinutes === "function") {
  check(
    "ageMinutes: a published_at that is no date is no age",
    ageMinutes({ published_at: "not a date" }) === null,
    `a NaN age compares false against the floor. Got: ${ageMinutes({ published_at: "not a date" })}`,
  );
}

finish("release-heal.mjs says which guard fired, and why");
