// The release state verify-released.mjs read, handed to release-alert.mjs in
// the same job, so one job waits for npm once (PROT-949).
//
// Both steps asked `releaseState()` the same question minutes apart, and each
// paid the whole re-read schedule (lib/release-state.mjs, 4 minutes) whenever a
// tagged version was absent — which is every publishing release, because npm
// serves a version minutes after accepting it. The alert's wait bought an
// answer the verify step already had.
//
// GITHUB_ENV, as PUBLISH_ACCEPTED and its siblings use: the runner exports it
// to every later step of the SAME job and to nothing else, so a hand-off can
// never be a different run's state. No hand-off — verify did not run, or died
// before it read — and the alert reads the registry itself, as it always did.
import { appendFileSync } from "node:fs";

import { newestPublished } from "./release-state.mjs";

export const HANDOFF = "RELEASE_STATE_VERIFIED";

const isText = (value) => typeof value === "string" && value.length > 0;
const isOrphan = (o) => o !== null && typeof o === "object" && [o.name, o.tag, o.version].every(isText);
const isUntagged = (u) =>
  u !== null &&
  typeof u === "object" &&
  [u.name, u.prefix].every(isText) &&
  Array.isArray(u.versions) &&
  u.versions.length > 0 &&
  u.versions.every(isText);

/**
 * Write the two lists the alert reads, as one line of JSON.
 *
 * Only what the alert prints: an untagged package's versions are cut to the
 * newest, which is the one it names. An untagged package with no version is
 * never in `releaseState`'s list, and is dropped here too rather than handed
 * over as a shape the reader would refuse.
 */
export function handOverState({ orphans, untagged }, env = process.env) {
  if (!env.GITHUB_ENV) return;
  const state = {
    orphans: orphans.map(({ name, tag, version }) => ({ name, tag, version })),
    untagged: untagged
      .map(({ name, prefix, versions }) => ({ name, prefix, newest: newestPublished(versions) }))
      .filter(({ newest }) => newest !== null)
      .map(({ name, prefix, newest }) => ({ name, prefix, versions: [newest] })),
  };
  appendFileSync(env.GITHUB_ENV, `${HANDOFF}=${JSON.stringify(state)}\n`);
}

/**
 * The handed-over state, or null when there is none to trust.
 *
 * Null for an absent variable AND for one that does not read as the two lists:
 * the caller then asks the registry, so a damaged hand-off costs the old wait
 * and never an alert raised, or withheld, on a guess.
 */
export function handedState(env = process.env) {
  const raw = env[HANDOFF];
  if (!raw) return null;
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    return null;
  }
  if (state === null || typeof state !== "object") return null;
  const { orphans, untagged } = state;
  if (!Array.isArray(orphans) || !Array.isArray(untagged)) return null;
  if (!orphans.every(isOrphan) || !untagged.every(isUntagged)) return null;
  return { orphans, untagged };
}
