// Whether a package's CURRENT version is already on the registry, asked before
// scripts/publish.mjs tries to upload it (FUT-5879).
//
// semantic-release bumps only the packages with releasable commits, so on most
// runs nearly every package sits at a version npm already has. publish.mjs used
// to find that out by trying the upload and reading npm's "cannot publish over
// the previously published versions" refusal. That refusal comes from the
// registry AFTER authentication, so it is only ever reached by a package whose
// OIDC exchange succeeds. A package with no Trusted Publisher never gets that
// far: npm stops at ENEEDAUTH, and an upload that had nothing to do failed the
// Release job on every push. Measured: @12-apps/scales@1.0.0, made by
// first-publish.mjs with NPM_TOKEN in run 46085694492, turned CD red on that run
// and on 46265800134 and 46285839839 although 1.0.0 was on the registry the
// whole time.
//
// Two answers, both positive evidence. Anything short of one returns null and
// the caller publishes exactly as before, so a wrong "no" costs nothing new:
//   - FIRST_PUBLISHED: scripts/first-publish.mjs put this name on the registry
//     earlier in THIS job, at the version in its manifest. Asked first because a
//     read straight after that write can still 404 (npm's read-after-write lag).
//   - `npm view <name>@<version> version` printed that exact version. A 404, an
//     empty answer, a restricted package read anonymously or any error is not
//     evidence, and falls through to the upload.

const REGISTRY = "https://registry.npmjs.org";

/** The names a step handed over as `VARIABLE=a b c` through GITHUB_ENV. */
function handedOver(variable, env) {
  return new Set((env[variable] ?? "").split(/\s+/).filter(Boolean));
}

/**
 * @param {{ name: string, version: string }} pkg the manifest about to be published
 * @param {(args: string[]) => { ok: boolean, output: string }} npm runs npm, in the package dir
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | null} why the upload is unnecessary, or null to publish as usual
 */
export function alreadyOnRegistry({ name, version }, npm, env = process.env) {
  if (handedOver("FIRST_PUBLISHED", env).has(name)) {
    return `${name}@${version} was first-published by this run — nothing left to upload`;
  }
  const { ok, output } = npm(["view", `${name}@${version}`, "version", `--registry=${REGISTRY}`]);
  if (ok && output.trim() === version) {
    return `${name}@${version} is already on the registry — nothing to upload`;
  }
  return null;
}
