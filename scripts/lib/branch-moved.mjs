// semantic-release's skip when the branch moved under it (PROT-82).
//
// Before it analyses a single commit, semantic-release checks that the branch it
// checked out is still the remote's tip. When a newer commit landed on main
// during the CD run, it logs the line below, publishes nothing and exits 0, the
// same exit code as a release. Runs 51031223416, 51032915374 and 49459229323 went
// green with `0 published` that way, and verify-released.mjs could not see it:
// it compares tags with the registry, and a skipped version was never tagged.

const BRANCH_BEHIND = /The local branch \S+ is behind the remote one/;

/** True when one package's semantic-release output is that skip. */
export function branchMoved(output) {
  return BRANCH_BEHIND.test(output);
}
