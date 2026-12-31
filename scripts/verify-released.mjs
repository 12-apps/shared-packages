// Fail when a package's tags and the registry disagree, in EITHER direction:
// a release TAG the registry never received, or a published VERSION no tag
// records. Both end with the package silently never releasing again; they need
// opposite remedies, so they are reported separately at the bottom of this file.
//
// WHY this exists. `semantic-release` decides what to release by looking at the
// tags: the commit range for a package is "everything since its newest
// `<pkg>-v*` tag". Tagging and publishing are separate steps here —
// semantic-release runs with `npmPublish:false` and `scripts/publish.mjs` does
// the upload over OIDC — so a run that dies between them leaves a tag for a
// version npm does not have.
//
// That state is self-perpetuating and SILENT. On every later run
// semantic-release sees its own tag, concludes the package has nothing new, and
// leaves `package.json` at the repo's committed version; `publish.mjs` then
// finds that version already on the registry and reports "skipped". Both steps
// succeed. The package simply never releases again, and nothing says so.
//
// It has happened: `auth-v1.22.0` was tagged by the run that shipped
// `createWebAuth`, that run then failed pushing to git, and `@12-apps/auth` sat
// at 1.21.0 while every subsequent release reported success. A consumer found
// it, two repositories away, as `Cannot find module '@12-apps/auth/react'`.
//
// The remedy for an orphan left by an EARLIER run is always the same and the
// message below prints it: delete the orphaned tag (and its GitHub Release) so
// the next run re-cuts that version.
//
// It is the wrong remedy for an orphan THIS run just made, and this step now
// runs on failure (`if: always()`) precisely so it sees those. Deleting the tag
// of a package whose publish failed minutes ago only re-cuts the version into
// the same failure — and when the failure was "npm obtained no credential",
// nothing about a re-run changes it. scripts/publish.mjs therefore hands over
// the names it did not get onto the registry (PUBLISH_INCOMPLETE, and the
// no-credential subset PUBLISH_WEDGED) and those orphans get the remedy in the
// right ORDER: fix the publish first, delete the tag second.
//
// Running right after the publish is also what makes this the step most exposed
// to the registry's read-after-write lag, and "absent" here is an instruction to
// DELETE A TAG. It reported @12-apps/feature-flags STUCK twice in one night over
// versions npm went on to serve minutes later — a red main, an alert, and a
// remedy that would have thrown away a good tag had anyone followed it. The wait
// that makes the verdict trustworthy lives in lib/release-state.mjs, shared with
// the two other steps that ask the same question; the messages below say how
// long it waited so the reader can weigh the answer.
import { appendFileSync } from "node:fs";

import {
  handedOver,
  newestPublished,
  publishDirs,
  recheckSchedule,
  recheckSeconds,
  releaseState,
} from "./lib/release-state.mjs";
import { handOverState } from "./lib/release-state-handoff.mjs";

const DIRS = publishDirs();
const WAITED = recheckSeconds(recheckSchedule());

const INCOMPLETE = handedOver("PUBLISH_INCOMPLETE");
const WEDGED = handedOver("PUBLISH_WEDGED");
// Names scripts/first-publish.mjs put on the registry EARLIER IN THIS JOB.
const BOOTSTRAPPED = handedOver("FIRST_PUBLISHED");
// Names scripts/publish.mjs got an `ok` from npm for, THIS run. An absence here
// is npm's read-after-write lag, not an orphan — see the ACCEPTED handling below.
const ACCEPTED = handedOver("PUBLISH_ACCEPTED");

function report(lines) {
  console.log(lines.join("\n"));
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    ["### Released-tag verification", "", ...lines.map((l) => `- ${l}`), ""].join("\n"),
  );
}

if (DIRS.length === 0) throw new Error("PUBLISH_DIRS is empty — nothing to verify");

const { orphans, untagged, unpublished, healthy } = releaseState(DIRS);
// For release-alert.mjs, later in this job: it asks the same question, and
// without this it waits out the same re-read schedule a second time (PROT-949).
// Written before anything below can fail, and whole: the alert applies its own
// PUBLISH_ACCEPTED and FIRST_PUBLISHED exemptions, as it does to its own read.
handOverState({ orphans, untagged });

const lines = [`${healthy.length + orphans.length} package(s) verified against the registry`];
if (unpublished.length > 0) {
  lines.push(
    `not yet on the registry, skipped: ${unpublished
      .map(({ name, tag }) => `${name} (tagged ${tag}, not on the registry yet)`)
      .join(", ")}`,
  );
}

/**
 * What to do about one orphan — which depends on whether THIS run made it.
 *
 * The tag deletion is the last move in every case; what changes is what has to
 * happen before it, and saying "delete the tag and re-run" to someone whose
 * publish step failed ten lines above sends them round the same loop.
 */
function remedy(name, tag) {
  const del = `git push origin --delete ${tag}`;
  if (WEDGED.has(name)) {
    return (
      `This run's publish could not authenticate for ${name} at all, which is what ` +
      `left the tag behind — see the Publish step's annotation for what npm ` +
      `reported. Deleting the tag now only re-cuts the version into the same ` +
      `failure, and a plain re-run will not fix it either. Fix the credential ` +
      `first; then delete the orphaned tag and its GitHub Release: ${del}`
    );
  }
  if (INCOMPLETE.has(name)) {
    return (
      `This run's publish did not get ${name} onto the registry, which is what left ` +
      `the tag behind. Fix that failure first; then delete the orphaned tag and its ` +
      `GitHub Release: ${del}`
    );
  }
  return (
    `The registry was re-read for ${WAITED}s before concluding this, so it is not ` +
    `propagation lag. Delete the orphaned tag and its GitHub Release, then ` +
    `re-run: ${del}`
  );
}

// A version THIS run's publish accepted is not an orphan at all — it is npm's
// read-after-write lag, caught by the step most exposed to it (see the file
// header). Reporting it as STUCK would print the delete remedy at a version
// npm is about to serve, which is the exact harm this hand-off exists to end.
const propagating = orphans.filter(({ name }) => ACCEPTED.has(name));
const stuckOrphans = orphans.filter(({ name }) => !ACCEPTED.has(name));

for (const { name, tag, version } of propagating) {
  console.log(
    `::warning::${name} is tagged ${tag} but ${version} is not on the registry yet — ` +
      `accepted by npm this run, not yet served; not an orphan — do not delete the tag. ` +
      `The registry was re-read for ${WAITED}s already; it can take several more minutes ` +
      `to serve a version it has already accepted.`,
  );
  lines.push(`**propagating**: ${name} tagged ${tag}, ${version} accepted by npm this run, not yet served`);
}

for (const { name, tag, version } of stuckOrphans) {
  console.log(
    `::error::${name} is tagged ${tag} but ${version} is not on the registry. ` +
      `Releases for this package are STUCK: semantic-release sees the tag and ` +
      `cuts nothing. ${remedy(name, tag)}`,
  );
  const caveat = WEDGED.has(name) || INCOMPLETE.has(name) ? " (this run's publish failed for it)" : "";
  lines.push(`**stuck**: ${name} tagged ${tag}, ${version} absent from the registry${caveat}`);
}

/**
 * The mirror of an orphan: a version on the registry that no tag records.
 *
 * Same ending as an orphan — the package stops releasing — but reached from the
 * other side and, until this check existed, reached SILENTLY. semantic-release
 * counts from the newest `<pkg>-v*` tag; with none it treats the next release as
 * the package's first, re-cuts the version already on npm, and publish.mjs
 * reports "skipped" because that version exists. Green run, nothing shipped.
 *
 * The remedy is the opposite of an orphan's. Do NOT delete anything: the tag is
 * what is missing. Point it at the commit whose release produced that version,
 * which is the merge the package's release notes were generated from. Tagging a
 * later commit is not wrong so much as lossy — the tag's only job is to give
 * semantic-release a floor, and a floor set too late just narrows the NEXT
 * release's commit range.
 */
function untaggedRemedy(prefix, version) {
  return (
    `Create the missing tag at the commit whose release published ${version}, ` +
    `then push it: git tag ${prefix}-v${version} <commit> && ` +
    `git push origin ${prefix}-v${version}`
  );
}

// A package THIS job just bootstrapped is untagged for the rest of the job by
// construction, so failing on it would make adding a package a red run the
// author cannot clear — the tag only exists once a release cuts one, and the
// recovery on the next push is what supplies it. Reported, never fatal.
const bootstrapped = untagged.filter(({ name }) => BOOTSTRAPPED.has(name));
const stuckUntagged = untagged.filter(({ name }) => !BOOTSTRAPPED.has(name));

for (const { name, prefix, versions } of bootstrapped) {
  const version = newestPublished(versions);
  lines.push(
    `first published this run: ${name}@${version} — no ${prefix}-v* tag yet, ` +
      `which the next push recovers`,
  );
}

for (const { name, prefix, versions } of stuckUntagged) {
  const version = newestPublished(versions);
  console.log(
    `::error::${name} is on the registry at ${version} but has no ${prefix}-v* tag. ` +
      `Releases for this package are STUCK, and silently: semantic-release has no ` +
      `floor to count from, so it re-cuts ${version}, npm refuses a version it ` +
      `already has, and the run stays green while nothing ships. ` +
      `${untaggedRemedy(prefix, version)}`,
  );
  lines.push(`**stuck**: ${name} published ${version} with no ${prefix}-v* tag recording it`);
}

report(lines);

if (stuckOrphans.length > 0 || stuckUntagged.length > 0) process.exitCode = 1;
