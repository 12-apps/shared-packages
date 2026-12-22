// semantic-release's skip when the branch moved under it (PROT-82).
//
// Before it analyses a single commit, semantic-release checks that the branch it
// checked out is still the remote's tip. When a newer commit landed on main
// during the CD run, it logs the line below, publishes nothing and exits 0, the
// same exit code as a release. Runs 51031223416, 51032915374 and 49459229323 went
// green with `0 published` that way, and verify-released.mjs could not see it:
// it compares tags with the registry, and a skipped version was never tagged.
//
// Only the core logger's own line counts: the whole line, anchored, with its
// `[10:17:28 AM] [semantic-release] › ℹ  ` prefix (the time is optional). A
// released package's output also holds every commit's raw message, logged by the
// commit-analyzer with its body lines unprefixed, so a commit that QUOTES the
// sentence must not read as a skip. A body that pastes the whole log line is
// caught by the second test: the skip returns before any plugin step, so a real
// skip's output never holds the commit-analyzer's lines.

const BRANCH_BEHIND =
  /^(?:\[[^\]\n]*\] )?\[semantic-release\] › ℹ +The local branch \S+ is behind the remote one, therefore a new version won't be published\.$/m;

const ANALYSED = /Analyzing commit: |Analysis of \d+ commits? complete/;

/** True when one package's semantic-release output is that skip. */
export function branchMoved(output) {
  return BRANCH_BEHIND.test(output) && !ANALYSED.test(output);
}
