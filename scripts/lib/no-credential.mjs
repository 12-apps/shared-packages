// The diagnosis scripts/publish.mjs prints when npm finished an upload with NO
// credential (ENEEDAUTH). Its own module to keep publish.mjs under the
// 400-line gate; publish.mjs decides WHEN it applies, this says what it means.
// `said` is the readable tail of npm's output, already filtered by the caller.

// The FIRST line, which is all a `::error::` annotation ever shows and the only
// part most readers see. It states what is known — npm finished with no
// credential — and attributes a cause only when npm's own oidc line supports
// one. This repo has already spent a day chasing an ENEEDAUTH; sending the next
// reader to a settings page that turns out to be correct is the same day again.
//
// With `--loglevel verbose` on, NO oidc line is itself evidence, and it points
// AWAY from the obvious answer: a package with no Trusted Publisher gets its
// exchange refused by the registry, and npm logs that refusal. Silence means
// npm never got as far as the exchange — the two paths it logs at `silly`
// (no `id-token: write`, no id_token at all) or an npm too old to have OIDC.
function headline(name, version, evidence) {
  if (evidence) {
    return `publish of ${name}@${version} failed: npm obtained no credential — ${evidence.reading}`;
  }
  return (
    `publish of ${name}@${version} failed: npm obtained no credential and logged no ` +
    "reason for it — check `id-token: write` on the job and npm >= 11.5.1 first, " +
    "since a missing Trusted Publisher would normally have logged the registry " +
    "refusing the exchange."
  );
}

// npm's ENEEDAUTH says "log in". Nobody can: this step publishes tokenlessly on
// purpose, so the fix is a settings page rather than a credential. Say so, say
// which of the several things that produce ENEEDAUTH npm actually reported, and
// say what state the package is left in — otherwise the next reader re-runs.
export function noCredentialDiagnosis(name, version, said, evidence) {
  return [
    headline(name, version, evidence),
    "",
    "ENEEDAUTH is npm's way of saying it had no credential — not which of several",
    "things denied it one. This step has no token by design: it authenticates by",
    "exchanging the GitHub OIDC id-token, and the registry allows that exchange",
    "only for a package with a Trusted Publisher.",
    "",
    ...(evidence
      ? ["npm's own log line for the exchange:", `  ${evidence.line}`]
      : [
          "npm printed no `oidc` line at all, though this step runs it at",
          "`--loglevel verbose`. Of npm's six ways to end up without a credential,",
          "only two print nothing at that level — a job without `id-token: write`,",
          "and no id_token to exchange — and an npm older than 11.5.1 has no OIDC",
          "code to log from. Rule those out before the Trusted Publisher below:",
          "when a package simply has none, the registry refuses the exchange and",
          "npm logs the refusal here.",
        ]),
    "",
    "The state this repo produces more often than any other, and the one worth",
    "checking as soon as npm names a refusal: a package's first publish is made",
    "with NPM_TOKEN by scripts/first-publish.mjs, and that creates the NAME but not",
    "the Trusted Publisher — the two are separate, and the second one is manual. A",
    "package left that way is stuck: first-publish.mjs skips it (the name exists)",
    "and this step can never authenticate for it, so it will publish NO further",
    "version until a Trusted Publisher is configured.",
    "",
    `Configure one by hand: npmjs.com → ${name} → Settings → Trusted Publisher →`,
    "GitHub Actions, repository `12-apps/shared-packages`, workflow `cd.yml`.",
    `(https://www.npmjs.com/package/${name}/access)`,
    "",
    "npm said:",
    said,
  ].join("\n");
}
