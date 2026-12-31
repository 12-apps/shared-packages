#!/usr/bin/env node
import { alert, check, failures } from "./lib/release-alert-selftest-harness.mjs";

/**
 * Proves scripts/release-alert.mjs raises ONE alert and takes it back.
 *
 * This is the only script here that writes to the repo rather than reading it,
 * and both directions are dangerous in a way a log will not show. If it fails to
 * recognise the issue it already opened, a package stuck for a week files seven
 * issues and the signal is buried in its own noise. If it fails to close a
 * resolved one, the next real outage arrives at an issue that is already open
 * and reads as known. Either way the alert stops meaning anything, which is the
 * exact failure this script was added to fix — auth-v1.22.0 went unreported for
 * four days across five red runs.
 *
 * So the GitHub API is a real HTTP server here, and each case asserts on the
 * REQUESTS made: an alert must be a POST once and a PATCH thereafter, and a
 * healthy release must close what it opened. `GITHUB_API_URL` is what makes that
 * possible, and it is not a test seam invented for the purpose — Actions sets it
 * on every runner, and it differs on Enterprise Server.
 *
 * `git` and `npm` are shims, so a case can state "this package is tagged 1.22.0
 * and the registry stops at 1.21.0" directly rather than building a repository
 * to imply it.
 */

const MARKER = "<!-- release-alert:shared-packages -->";
const STUCK = { auth: { tag: "auth-v1.22.0", versions: ["1.20.0", "1.21.0"] } };
const HEALTHY = { auth: { tag: "auth-v1.22.0", versions: ["1.21.0", "1.22.0"] } };

// ── A stuck package with no alert open: file one ────────────────────────────
const opened = await alert({ plan: STUCK });

check(
  "a stuck package opens an issue",
  opened.creations.length === 1,
  `expected exactly one POST /issues, got ${JSON.stringify(opened.calls.map((c) => `${c.method} ${c.path}`))}`,
);
check(
  "the issue names the package, the tag and the version npm is missing",
  [/auth/, /auth-v1\.22\.0/, /1\.22\.0/].every((part) => part.test(opened.creations[0]?.body ?? "")),
  `a reader must be able to act without opening the run. Body was:\n    ${opened.creations[0]?.body}`,
);
check(
  "the issue carries the marker that lets the next run find it",
  (opened.creations[0]?.body ?? "").includes(MARKER),
  "without the marker every later run files a NEW issue for the same outage",
);

// ── The hourly heal spent its 3 attempts: say so, with the run, in the headline ─
const HEAL_RUN = "https://github.com/12-apps/shared-packages/actions/runs/52800000001";
const healSpent = await alert({ plan: STUCK, env: { HEAL_EXHAUSTED: `auth-v1.22.0=${HEAL_RUN}` } });
// The whole line of the issue body, compared exactly: the tag and the run URL,
// each in its place (`creations[].body` is the raw JSON request).
const HEAL_LINE = `- \`auth-v1.22.0\` — last heal run: ${HEAL_RUN}`;
check(
  "a tag whose hourly heal failed is named with the failed run's URL",
  `${JSON.parse(healSpent.creations[0]?.body ?? "{}").body ?? ""}`.split("\n").some((line) => line === HEAL_LINE),
  `release-heal.mjs alerts through this script; the reader needs the run that failed. Body:\n    ${healSpent.creations[0]?.body}`,
);
check(
  "and the alert says the next merge's CD will still re-cut it",
  /next merge/i.test(healSpent.creations[0]?.body ?? "") && /next merge/i.test(healSpent.output),
  `the headline is what Slack and the commit status carry. Output:\n    ${healSpent.output}`,
);

// The section itself, whole (FUT-9604): its blank lines and every sentence in
// place, between the stuck-packages section above it and the footer below.
const HEAL_SECTION = [
  "see the run above.",
  "",
  "### The hourly heal's 3 attempts failed",
  "",
  "The watchdog started CD 3 times for each of these and the tag is still",
  "orphaned, so it will not start another: a package that cannot publish would",
  "otherwise get a CD every hour. The next merge's CD still deletes the",
  "orphaned tag and re-cuts it (`scripts/recover-orphans.mjs`).",
  "",
  HEAL_LINE,
  "---",
].join("\n");
const healBody = `${JSON.parse(healSpent.creations[0]?.body ?? "{}").body ?? ""}`;
check(
  "the hourly heal's section reads whole, blank lines included",
  healBody.includes(HEAL_SECTION),
  `expected:\n${HEAL_SECTION}\n    Body:\n    ${healBody}`,
);
check(
  "an alert with no exhausted heal has no heal section",
  !`${JSON.parse(opened.creations[0]?.body ?? "{}").body ?? ""}`.includes("hourly heal"),
  `a heading over an empty list reads as a heal that failed. Body:\n    ${opened.creations[0]?.body}`,
);
check(
  "the headline names each exhausted tag with its last run",
  healSpent.output.includes(`The hourly heal's 3 attempts failed for auth-v1.22.0 (last: ${HEAL_RUN});`),
  `Output:\n    ${healSpent.output}`,
);

// ── The same package, still stuck, with the alert already open ──────────────
const again = await alert({
  plan: STUCK,
  issues: [{ number: 42, body: `${MARKER}\nprevious state`, pull_request: null }],
});

check(
  "a second failing run does NOT file a second issue",
  again.creations.length === 0,
  `a package stuck for a week must be one conversation, not seven issues. Calls:\n    ${again.calls
    .map((c) => `${c.method} ${c.path}`)
    .join("\n    ")}`,
);
check(
  "it rewrites the open issue instead",
  again.of("PATCH", "/issues/42").length === 1,
  "the top of the thread must show the CURRENT state, not the first run's",
);
check(
  "and comments, so the thread shows it is still happening",
  again.of("POST", "/issues/42/comments").length === 1,
  "a silently-edited issue gives a watcher no notification that it recurred",
);

// ── A pull request is an issue to this API, and must not be mistaken for one ─
const prShaped = await alert({
  plan: STUCK,
  issues: [{ number: 7, body: `${MARKER}`, pull_request: { url: "..." } }],
});

check(
  "a pull request carrying the marker is not treated as the alert issue",
  prShaped.creations.length === 1 && prShaped.of("PATCH", "/issues/7").length === 0,
  `/issues returns PRs too; editing one instead of the alert would comment on\n    someone's PR and leave the outage unreported. Calls:\n    ${prShaped.calls
    .map((c) => `${c.method} ${c.path}`)
    .join("\n    ")}`,
);

// ── Recovered: the alert must take itself back ──────────────────────────────
const closed = await alert({
  plan: HEALTHY,
  issues: [{ number: 42, body: `${MARKER}\nstuck`, pull_request: null }],
});

check(
  "a healthy release closes the open alert",
  closed.of("PATCH", "/issues/42").some((c) => c.body.includes('"state":"closed"')),
  `an alert nobody closes is one the next outage hides behind. Calls:\n    ${closed.calls
    .map((c) => `${c.method} ${c.path} ${c.body}`)
    .join("\n    ")}`,
);
check(
  "closing does not also file a new issue",
  closed.creations.length === 0,
  "a healthy run must not raise an alert about being healthy",
);

// ── Healthy, with nothing open: say nothing at all ──────────────────────────
const quiet = await alert({ plan: HEALTHY });

check(
  "a healthy release with no alert open writes nothing",
  quiet.calls.every((c) => c.method === "GET"),
  `the ordinary case must be silent. Calls:\n    ${quiet.calls.map((c) => `${c.method} ${c.path}`).join("\n    ")}`,
);

// ── A failed job with nothing stuck is still worth saying ───────────────────
const jobFailed = await alert({ plan: HEALTHY, env: { RELEASE_JOB_STATUS: "failure" } });

check(
  "a failed release job alerts even when no package is stuck",
  jobFailed.creations.length === 1,
  "a run that shipped nothing is worth an alert even when it left no orphan behind",
);

// ── A version THIS run's publish accepted must not raise an alert ───────────
//
// release-alert.mjs asks the same question verify-released.mjs does, over the
// same run, so it has to reach the same verdict: an absence npm accepted this
// run is propagation lag, not a stuck package, and must not file an issue or
// post the failing commit status.
const propagating = await alert({
  plan: STUCK,
  env: { PUBLISH_ACCEPTED: "@selftest/auth" },
});

check(
  "a package this run's publish accepted does not open an alert issue",
  propagating.creations.length === 0,
  `filing an issue for a version npm is still propagating is the exact false\n    alarm this ticket removes. Calls:\n    ${propagating.calls
    .map((c) => `${c.method} ${c.path}`)
    .join("\n    ")}`,
);
check(
  "and it does not post the failing commit status either",
  propagating.of("POST", "/statuses/").length === 0,
  `Calls:\n    ${propagating.calls.map((c) => `${c.method} ${c.path}`).join("\n    ")}`,
);

// ── The no-credential case keeps its own remedy ─────────────────────────────
const wedged = await alert({
  plan: HEALTHY,
  env: { PUBLISH_WEDGED: "@12-apps/auth", RELEASE_JOB_STATUS: "failure" },
});

check(
  "a package npm could not authenticate for gets the Trusted Publisher remedy",
  /Trusted Publisher/i.test(wedged.creations[0]?.body ?? ""),
  `"a plain re-run will not fix this" is the whole point of distinguishing it.\n    Body was:\n    ${wedged.creations[0]?.body}`,
);

// ── The alert channel itself is missing ─────────────────────────────────────
//
// The one case where this script's own premise fails. Its header says a GitHub
// issue is "the alert channel this repo already has" — on `12-apps/shared-packages`
// that is false, because Issues are disabled, so `POST /issues` answers 410 and
// the alert degrades to a line in the run's log: the exact place the header says
// nobody looks. It has to say so, and say it differently depending on whether a
// webhook carried the alert anyway, or the dead channel is itself invisible.
const noChannel = await alert({ plan: STUCK, createStatus: 410 });

const SHA = "c4471bb6c67270667a102b775beca48539906168";
const statusOf = (run) => JSON.parse(run.of("POST", `/statuses/${SHA}`)[0]?.body ?? "{}");

check(
  "it falls back to a commit status on the released commit",
  statusOf(noChannel).state === "failure" && statusOf(noChannel).context === "release/delivery",
  `a repository with Issues disabled still has ONE durable channel, and using it is\n    the difference between a red mark on main and a line in a log. Calls:\n    ${JSON.stringify(noChannel.calls.map((c) => `${c.method} ${c.path}`))}`,
);
check(
  "the status carries the headline and a link to the run",
  /Release is STUCK/.test(statusOf(noChannel).description ?? "") &&
    (statusOf(noChannel).description ?? "").length <= 140 &&
    /actions\/runs/.test(statusOf(noChannel).target_url ?? ""),
  `the API REJECTS a description over 140 characters, which would lose the fallback\n    exactly when the headline is longest. Status was: ${JSON.stringify(statusOf(noChannel))}`,
);
check(
  "and it says the fallback does not follow the problem forward",
  /does not follow the problem onto later commits/.test(noChannel.output) &&
    /Issues are disabled/.test(noChannel.output),
  `a weaker channel presented as an equal one stops anyone fixing the real one.\n    Output was:\n    ${noChannel.output}`,
);
check(
  "the headline is still emitted, so the reason is not all a reader gets",
  /::error::Release is STUCK for \S*auth — tagged, but never published/.test(noChannel.output),
  `the alert's CONTENT must survive its channel failing.\n    Output was:\n    ${noChannel.output}`,
);

// Only the failing half is ever posted, which the "healthy release with no
// alert open writes nothing" case above already asserts — it caught a first
// attempt at this that wrote a green status on every release. A status belongs
// to ONE commit, so a red mark on a commit whose release really did fail stays
// true, and there is no repository-wide flag needing a clear.

// With no SHA there is no commit to mark — the blackout message is the honest one.
const blackout = await alert({ plan: STUCK, createStatus: 410, env: { GITHUB_SHA: "" } });

check(
  "with no issue, no status and no webhook it says the alert reached nobody",
  /::error::THIS ALERT REACHED NOBODY/.test(blackout.output),
  `this is the state the script exists to end, and it has to be able to say so.\n    Output was:\n    ${blackout.output}`,
);

// ── The hand-off from verify-released.mjs: one job waits for npm once (PROT-949) ──
// verify-released.mjs, earlier in the same job, already read the registry and
// waited out npm's lag. What it handed over is the state; the registry is not
// asked again. Each case below sets the registry and the hand-off to DISAGREE,
// so the verdict shows which of the two was read.
const HANDED_HEALTHY = JSON.stringify({ orphans: [], untagged: [] });
const HANDED_STUCK = JSON.stringify({
  orphans: [{ name: "@selftest/auth", tag: "auth-v1.23.0", version: "1.23.0" }],
  untagged: [],
});

// A schedule of one 6-second re-read: a run that asks the registry about the
// stuck plan sleeps through it, and a run that uses the hand-off does not.
const startedAt = Date.now();
const handedHealthy = await alert({
  plan: STUCK,
  env: { RELEASE_STATE_VERIFIED: HANDED_HEALTHY, RELEASE_ABSENCE_RECHECK_MS: "6000" },
});
const handedMs = Date.now() - startedAt;

check(
  "with verify's state handed over, the alert does not wait for npm again",
  handedMs < 3_000,
  `the registry's 6s re-read was waited out a second time: the run took ${handedMs} ms`,
);
check(
  "and it raises nothing the handed-over state does not hold",
  handedHealthy.creations.length === 0 && /release healthy/.test(handedHealthy.output),
  `the registry was read instead of the hand-off. Output:\n    ${handedHealthy.output}`,
);
check(
  "and it says where the state came from",
  /as verify-released\.mjs read it this job/.test(handedHealthy.output),
  `a reader of the log must see that no registry read happened here. Output:\n    ${handedHealthy.output}`,
);

const handedStuck = await alert({ plan: HEALTHY, env: { RELEASE_STATE_VERIFIED: HANDED_STUCK } });
check(
  "a handed-over orphan opens the issue, naming the tag verify read",
  handedStuck.creations.length === 1 && /auth-v1\.23\.0/.test(handedStuck.creations[0]?.body ?? ""),
  `expected one POST /issues naming auth-v1.23.0, got ${JSON.stringify(handedStuck.creations)}`,
);

// The alert's own exemptions apply to a handed-over state as to its own read.
const handedAccepted = await alert({
  plan: HEALTHY,
  env: { RELEASE_STATE_VERIFIED: HANDED_STUCK, PUBLISH_ACCEPTED: "@selftest/auth" },
});
check(
  "a handed-over orphan npm accepted this run is still a warning, not an alert",
  handedAccepted.creations.length === 0 && /::warning::@selftest\/auth is tagged auth-v1\.23\.0/.test(handedAccepted.output),
  `PUBLISH_ACCEPTED must exempt it whichever way the state arrived. Output:\n    ${handedAccepted.output}`,
);

const HANDED_UNTAGGED = JSON.stringify({
  orphans: [],
  untagged: [{ name: "@selftest/auth", prefix: "auth", versions: ["1.22.0"] }],
});
const handedUntagged = await alert({ plan: HEALTHY, env: { RELEASE_STATE_VERIFIED: HANDED_UNTAGGED } });
check(
  "a handed-over untagged package opens the issue with its version and prefix",
  handedUntagged.creations.length === 1 &&
    /on the registry at 1\.22\.0 with no `auth-v\*` tag/.test(handedUntagged.creations[0]?.body ?? ""),
  `expected the published-never-tagged line. Body:\n    ${handedUntagged.creations[0]?.body}`,
);
const handedBootstrapped = await alert({
  plan: HEALTHY,
  env: { RELEASE_STATE_VERIFIED: HANDED_UNTAGGED, FIRST_PUBLISHED: "@selftest/auth" },
});
check(
  "and one first published this job is still exempt",
  handedBootstrapped.creations.length === 0,
  `FIRST_PUBLISHED must exempt it whichever way the state arrived. Output:\n    ${handedBootstrapped.output}`,
);

// ── No hand-off, or one that cannot be trusted: the registry is read, as before ──
for (const [what, value] of [
  ["no hand-off", ""],
  ["a hand-off that is not JSON", "{orphans"],
  ["a hand-off that is JSON null", "null"],
  ["a hand-off with a list missing", JSON.stringify({ orphans: [] })],
  ["a hand-off that is JSON text and no object", '"healthy"'],
  ["a hand-off whose lists are no lists", JSON.stringify({ orphans: {}, untagged: {} })],
  ["a hand-off whose orphan has no tag", JSON.stringify({ orphans: [{ name: "@selftest/auth" }], untagged: [] })],
  ["a hand-off whose orphan is null", JSON.stringify({ orphans: [null], untagged: [] })],
  ...[
    ["is null", null],
    ["has no prefix", { name: "@selftest/auth", versions: ["1.22.0"] }],
    ["has no version", { name: "@selftest/auth", prefix: "auth", versions: [] }],
    ["has versions that are no list", { name: "@selftest/auth", prefix: "auth", versions: "1.22.0" }],
    ["has a version that is no text", { name: "@selftest/auth", prefix: "auth", versions: [null] }],
  ].map(([what, entry]) => [
    `a hand-off whose untagged package ${what}`,
    JSON.stringify({ orphans: [], untagged: [entry] }),
  ]),
]) {
  const fallback = await alert({ plan: STUCK, env: { RELEASE_STATE_VERIFIED: value } });
  check(
    `with ${what}, the alert reads the registry itself`,
    fallback.creations.length === 1 &&
      /auth-v1\.22\.0/.test(fallback.creations[0]?.body ?? "") &&
      !/as verify-released\.mjs read it/.test(fallback.output),
    `the registry's own answer (auth-v1.22.0 stuck) must be what is raised. Output:\n    ${fallback.output}`,
  );
}

if (failures.length > 0) {
  console.log(`\n${failures.length} failure(s):\n`);
  for (const failure of failures) console.log(`  FAIL  ${failure}\n`);
  process.exit(1);
}
console.log("\nrelease-alert.mjs raises one alert and takes it back");
