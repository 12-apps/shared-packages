// The age guard on an orphaned tag, shared by the script that deletes it
// (recover-orphans.mjs) and the one that starts the CD that deletes it
// (release-heal.mjs), so the two cannot hold different floors for one deletion.
// Read through ./release-state.mjs, which re-exports both.

/**
 * The age guard's floor, in minutes: RELEASE_ORPHAN_MIN_AGE_MIN, default 30.
 *
 * Shared by the two scripts that act on an orphan — recover-orphans.mjs, which
 * deletes it, and release-heal.mjs, which starts the CD that deletes it — so
 * they cannot hold two different floors for one deletion. An override that is
 * not a whole number of minutes falls back to 30: a NaN floor would compare
 * false against every age and switch the guard off.
 */
export function orphanMinAge(env = process.env) {
  const raw = Number.parseInt(env.RELEASE_ORPHAN_MIN_AGE_MIN ?? "", 10);
  return Number.isFinite(raw) && raw >= 0 ? raw : 30;
}

/**
 * Minutes since a GitHub Release's `published_at`, or null when there is
 * nothing to measure from — no Release, or one somehow missing the field.
 *
 * `published_at` and not `created_at`: `created_at` is the TAGGED COMMIT's
 * date, which can be arbitrarily old — the release is cut long after the code
 * it names was written. Only the Release's own `published_at` says when npm was
 * actually asked to serve this version. See recover-orphans.mjs's header.
 *
 * @param {{ published_at?: string | null } | null | undefined} release
 * @param {number} [now]
 * @returns {number | null}
 */
export function ageMinutes(release, now = Date.now()) {
  if (!release?.published_at) return null;
  const publishedAt = Date.parse(release.published_at);
  if (Number.isNaN(publishedAt)) return null;
  return (now - publishedAt) / 60_000;
}
