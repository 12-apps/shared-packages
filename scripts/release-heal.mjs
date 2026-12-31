// Start CD for an orphaned release tag within the hour, instead of waiting for
// the next merge to do it.
//
// WHY this exists when recover-orphans.mjs already heals an orphan. It does, but
// only as the first step of cd.yml, and cd.yml only runs after a push to main
// passes CI. So a publish that fails leaves its package stuck until somebody
// merges something else. On 2026-12-30 CD 52797624177 failed `npm publish
// @12-apps/tenant@1.27.1` at 17:21Z (a sigstore 409), and tenant-v1.27.1 sat
// orphaned until the next merge's CD re-cut it at 18:39Z. Two fronts waited on
// it, and nobody could clear it by hand from an agent session.
//
// WHAT it does, and what it deliberately does not. It runs in the hourly
// watchdog, finds the orphans with the same reading every release script uses
// (lib/release-state.mjs), and makes ONE `workflow_dispatch` of cd.yml naming
// them. It deletes NOTHING itself: the dispatched CD runs recover-orphans.mjs
// like any other release, so that script stays the only code that deletes a tag
// or a Release, with its own age guard and its own re-reads of the registry.
// This script only decides WHEN to start it.
//
// THE THREE GUARDS, each one an incident it would otherwise cause:
//
//   - The age guard (RELEASE_ORPHAN_MIN_AGE_MIN, shared with recover-orphans.mjs
//     through lib/release-state.mjs). A Release younger than the floor is more
//     likely still propagating on npm than stuck, so it is left alone, by the
//     same rule and the same knob: no Release counts as old enough.
//   - No CD running. Any cd.yml run on main whose status is not `completed`
//     (queued, pending, waiting, in progress) means a release is already on
//     its way, and its own recover-orphans will heal the tag. A dispatch would
//     only queue behind it in `cd-main`, and then start a second release on
//     main that has nothing left to do.
//   - At most HEAL_MAX_ATTEMPTS (3) attempts per tag, the owner's choice on
//     2026-12-30. The dispatched run is titled `CD heal <tags>` (cd.yml's
//     run-name), so the Actions run history IS the record: each completed heal
//     run naming the tag is one attempt spent, whatever its conclusion. A tag
//     with 3 is not dispatched for again, and the watchdog alerts once instead.
//     One dispatch per tag per hourly run, so the attempts land on 3 separate
//     runs. Without the cap, a package that genuinely cannot publish would
//     start a CD every hour, for ever. The next merge's CD still re-cuts it,
//     exactly as before this script existed.
//
// RELEASE_AUTO_RECOVER=false turns this off with the rest of the auto-healing.
// RELEASE_HEAL_DRY_RUN=true prints the decision and sends no POST: the live
// check of this script is a `dry_run` dispatch of the watchdog.
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { ageMinutes, orphanMinAge, publishDirs, releaseState } from "./lib/release-state.mjs";

/**
 * @typedef {{ name: string, tag: string, version: string }} Orphan
 * @typedef {{ id: number, status: string, conclusion: string | null, display_title: string,
 *   html_url: string, updated_at: string }} Run
 * @typedef {{ tag: string, run: Run, attempts: number }} Exhausted
 * @typedef {{
 *   dispatch: string[],
 *   young: Array<{ tag: string, age: number }>,
 *   exhausted: Exhausted[],
 *   newlyExhausted: Exhausted[],
 *   blockedBy: Run | null,
 * }} Decision
 */

/** The title prefix cd.yml's `run-name` gives a dispatched run. */
const HEAL_TITLE = "CD heal ";

/** How many heal runs one tag may get before the watchdog gives up and alerts. */
export const HEAL_MAX_ATTEMPTS = 3;

/**
 * The tags a heal run's title names, as whole tokens.
 *
 * Tokens and not a substring test: `CD heal tenant-v1.27.10` contains
 * `tenant-v1.27.1`, and a substring match would spend an attempt of a tag that
 * never had one.
 *
 * @param {string} title
 * @returns {string[]}
 */
export function healTitleTags(title) {
  if (!`${title}`.startsWith(HEAL_TITLE)) return [];
  return `${title}`.slice(HEAL_TITLE.length).split(/[\s,]+/).filter(Boolean);
}

/**
 * What to do about the orphans, decided from data alone — no API, no registry,
 * no clock — so every guard is testable on its own.
 *
 * `ages[tag]` is minutes since the tag's GitHub Release was published, or null
 * when there is no Release (old enough, as in recover-orphans.mjs). `activeRuns`
 * are cd.yml runs on main; any whose status is not `completed` blocks the
 * dispatch. `healRuns` are cd.yml's dispatched runs; each completed one naming
 * a tag is one of its HEAL_MAX_ATTEMPTS. `since` is when the previous watchdog
 * run started (ISO), or null: a tag whose last attempt completed after it is
 * one no run has alerted on yet.
 *
 * @param {{ orphans: Orphan[], ages: Record<string, number | null>, activeRuns: Run[],
 *   healRuns: Run[], minAge: number, since?: string | null }} input
 * @returns {Decision}
 */
export function healDecision({ orphans, ages, activeRuns, healRuns, minAge, since = null }) {
  const blockedBy = activeRuns.find((run) => run.status !== "completed") ?? null;
  /** @type {Decision} */
  const decision = { dispatch: [], young: [], exhausted: [], newlyExhausted: [], blockedBy };

  for (const { tag } of orphans) {
    const attempts = healAttempts(tag, healRuns);
    if (attempts.length >= HEAL_MAX_ATTEMPTS) {
      const spent = { tag, run: attempts[0], attempts: attempts.length };
      decision.exhausted.push(spent);
      if (completedSince(spent.run, since)) decision.newlyExhausted.push(spent);
      continue;
    }
    const age = ages[tag] ?? null;
    if (age !== null && age < minAge) {
      decision.young.push({ tag, age });
      continue;
    }
    if (!blockedBy) decision.dispatch.push(tag);
  }
  return decision;
}

/**
 * The completed heal runs naming this tag, newest first: the attempts it has
 * already spent. A run still going is not counted here; it blocks the dispatch
 * as an active run instead.
 *
 * @param {string} tag
 * @param {Run[]} runs
 * @returns {Run[]}
 */
function healAttempts(tag, runs) {
  const spent = (/** @type {Run} */ run) =>
    run.status === "completed" && healTitleTags(run.display_title).includes(tag);
  return runs.filter(spent).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
}

/**
 * Whether the run completed after `since` — so no earlier watchdog run can
 * have alerted on it. No `since` counts as yes: a repeat over a miss.
 *
 * @param {Run} run
 * @param {string | null} since
 */
function completedSince(run, since) {
  const sinceMs = since ? Date.parse(since) : Number.NaN;
  return Number.isNaN(sinceMs) || Date.parse(run.updated_at) > sinceMs;
}

const API = process.env.GITHUB_API_URL ?? "https://api.github.com";
const SERVER = process.env.GITHUB_SERVER_URL ?? "https://github.com";
const REPO = process.env.GITHUB_REPOSITORY ?? "";
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const RUN_ID = process.env.GITHUB_RUN_ID ?? "";
const ENABLED = process.env.RELEASE_AUTO_RECOVER !== "false";
const DRY_RUN = process.env.RELEASE_HEAL_DRY_RUN === "true";

/**
 * @param {string} path
 * @param {RequestInit} [init]
 */
function api(path, init = {}) {
  return fetch(`${API}/repos/${REPO}${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
      "x-github-api-version": "2022-11-28",
      ...(init.headers ?? {}),
    },
  });
}

/**
 * A workflow's runs, or a thrown error naming the HTTP status.
 *
 * Thrown rather than read as "no runs": an empty answer here means "nothing is
 * running" and "no attempt spent", which are the two answers that DISPATCH.
 * Failing to read must never be mistaken for either.
 *
 * @param {string} workflow
 * @param {string} query
 * @returns {Promise<Run[]>}
 */
async function workflowRuns(workflow, query) {
  const response = await api(`/actions/workflows/${workflow}/runs?${query}`);
  if (!response.ok) throw new Error(`could not list ${workflow} runs (HTTP ${response.status})`);
  const { workflow_runs: runs = [] } = await response.json();
  return runs;
}

/**
 * Minutes since the tag's GitHub Release was published, by recover-orphans.mjs's
 * rule: no Release, or a lookup that failed, is null — old enough.
 *
 * @param {string} tag
 */
async function releaseAge(tag) {
  const response = await api(`/releases/tags/${encodeURIComponent(tag)}`);
  if (!response.ok) return null;
  return ageMinutes(await response.json());
}

/**
 * When the previous watchdog run started, or null when there is none to read.
 *
 * Null makes every exhausted tag "new", so a failed read costs a repeated alert
 * rather than a missed one: of the two, only the missed one is silent.
 */
async function previousWatchdogStart() {
  try {
    const runs = await workflowRuns("release-watchdog.yml", "per_page=10");
    const previous = runs.find((run) => `${run.id}` !== RUN_ID);
    return previous?.created_at ?? null;
  } catch {
    return null;
  }
}

/** @param {string[]} lines */
function summarize(lines) {
  console.log(lines.join("\n"));
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    ["### Hourly heal", "", ...lines.map((line) => `- ${line}`), ""].join("\n"),
  );
}

/**
 * Hand the exhausted tags to release-alert.mjs, and tell the workflow whether
 * this run is the first to see one, which is what lets the hourly run alert.
 *
 * `HEAL_EXHAUSTED` is `tag=runUrl` tokens, space-separated, read with
 * lib/release-state.mjs's `handedOver` like every other hand-off.
 *
 * @param {Decision} decision
 */
function handOver(decision) {
  if (process.env.GITHUB_ENV && decision.exhausted.length > 0) {
    const tokens = decision.exhausted.map(({ tag, run }) => `${tag}=${run.html_url}`);
    appendFileSync(process.env.GITHUB_ENV, `HEAL_EXHAUSTED=${tokens.join(" ")}\n`);
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `alert=${decision.newlyExhausted.length > 0}\n`);
  }
}

/** @param {Decision} decision */
function describe(decision) {
  const lines = [];
  for (const { tag, run } of decision.exhausted) {
    lines.push(
      `**exhausted**: ${tag} had its ${HEAL_MAX_ATTEMPTS} automatic attempts, the last ${run.html_url} ` +
        `(${run.conclusion}); not dispatching again. The next merge's CD will still re-cut it (recover-orphans.mjs).`,
    );
  }
  for (const { tag, age } of decision.young) {
    lines.push(`**waiting**: ${tag}'s GitHub Release is only ${Math.round(age)}m old, under the age guard`);
  }
  if (decision.blockedBy) {
    const run = decision.blockedBy;
    lines.push(
      `**waiting**: CD run ${run.html_url} is ${run.status}; its recover-orphans heals the orphans itself`,
    );
  }
  return lines;
}

/** @param {string[]} tags */
async function dispatch(tags) {
  const response = await api("/actions/workflows/cd.yml/dispatches", {
    method: "POST",
    body: JSON.stringify({ ref: "main", inputs: { tag: tags.join(",") } }),
  });
  return response;
}

/**
 * Everything the decision needs from the outside: the orphans, their Releases'
 * ages, and the CD run history. Null when there is no orphan at all.
 */
async function observe() {
  const { orphans } = releaseState(publishDirs());
  if (orphans.length === 0) return null;
  /** @type {Record<string, number | null>} */
  const ages = {};
  for (const { tag } of orphans) ages[tag] = await releaseAge(tag);
  const activeRuns = await workflowRuns("cd.yml", "branch=main&per_page=20");
  const healRuns = await workflowRuns("cd.yml", "event=workflow_dispatch&branch=main&per_page=50");
  const base = { orphans, ages, activeRuns, healRuns, minAge: orphanMinAge() };
  // The previous watchdog run is only worth asking about when a tag is exhausted.
  const since = healDecision(base).exhausted.length > 0 ? await previousWatchdogStart() : null;
  return healDecision({ ...base, since });
}

/**
 * Start CD for the tags the decision chose, unless the kill switch or the dry
 * run says not to. Returns the summary line for what happened.
 *
 * @param {string[]} tags
 */
async function act(tags) {
  if (!ENABLED) return `RELEASE_AUTO_RECOVER=false, so no CD was started for ${tags.join(", ")}`;
  if (DRY_RUN) return `dry run: would dispatch cd.yml on main with tag=${tags.join(",")}, sent nothing`;
  const response = await dispatch(tags);
  if (!response.ok) {
    console.log(
      `::error::could not start CD for ${tags.join(", ")} (HTTP ${response.status}): ` +
        `${await response.text()}. The watchdog job needs \`actions: write\`.`,
    );
    process.exitCode = 1;
    return `**stuck**: CD dispatch for ${tags.join(", ")} refused (HTTP ${response.status})`;
  }
  return `**dispatched**: CD heal ${tags.join(",")} on main — ${SERVER}/${REPO}/actions/workflows/cd.yml`;
}

async function main() {
  if (!TOKEN || !REPO) {
    console.log("no GITHUB_TOKEN/GITHUB_REPOSITORY — hourly heal skipped");
    return;
  }
  const decision = await observe();
  if (!decision) {
    handOver({ dispatch: [], young: [], exhausted: [], newlyExhausted: [], blockedBy: null });
    summarize(["no orphaned release tags — nothing to heal"]);
    return;
  }
  handOver(decision);
  for (const { tag, run } of decision.newlyExhausted) {
    console.log(
      `::error::${tag} is still orphaned after ${HEAL_MAX_ATTEMPTS} automatic attempts, the last ${run.html_url}. ` +
        `The watchdog will not dispatch for it again; the next merge's CD will still re-cut it.`,
    );
  }
  const lines = describe(decision);
  if (decision.dispatch.length > 0) lines.push(await act(decision.dispatch));
  summarize(lines.length > 0 ? lines : ["orphans found, nothing to dispatch"]);
}

// A failed read of the Actions API dispatches nothing and goes red: the reads
// it could not make are the two guards that say "do not start a release".
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await main();
  } catch (error) {
    console.log(`::error::hourly heal dispatched nothing: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}
