### E-draft — A release job waits for npm once: verify hands its state to the alert
**Date:** 2026-12-31 · **Ticket:** PROT-949 · **Status:** Draft — selftest proof; live times pending after merge
**Mechanism:** release verification and alert (`cd.yml`, `release-watchdog.yml`) · **Status:** Open. Verdict at the first three CD runs after the merge whose verify step waits for npm. Revert if the alert raises, or withholds, something the verify step of the same job did not read. Rollback: revert this PR.

**Question:** does the alert step need its own registry read when the verify step of the same job has just made one?

**What was measured (the 8 successful cd.yml runs of 2026-12-31 04:14Z to 06:54Z):** `scripts/verify-released.mjs` and `scripts/release-alert.mjs` each call `releaseState()`, with the same re-read schedule (10+20+30+60+60+60 s) for npm's read-after-write lag. In 3 of the 8 runs the verify step waited for npm, and the alert then waited again:

| run | verify step | alert step |
|---|---|---|
| 52899751772 | 269 s | 159 s |
| 52905650505 | 265 s | 266 s |
| 52914810340 | 273 s | 93 s |

In the other 5 runs nothing was absent: verify took 16 to 20 s and the alert 17 to 26 s, each reading every package once.

**What changed:** the verify step writes the two lists it read (orphans, untagged) to `GITHUB_ENV` as `RELEASE_STATE_VERIFIED`, one line of JSON. The alert uses that state and does not read the registry. With no hand-off (verify did not run, or failed before it read), or one that does not read as the two lists, the alert reads the registry as before. The alert's own exemptions (`PUBLISH_ACCEPTED`, `FIRST_PUBLISHED`) and what it raises are unchanged. No workflow file changed: `GITHUB_ENV` already reaches the alert step in both workflows.

**What the alert no longer does:** its second read gave npm up to 4 more minutes to serve a version. A version npm accepted this run was already a warning and not an alert (`PUBLISH_ACCEPTED`), and a job whose verify step failed alerts on `RELEASE_JOB_STATUS` whatever the second read found, so no alert depended on it.

**Proof before merge:** `scripts/verify-released-selftest.mjs` and `scripts/release-alert-selftest.mjs` (both in `pnpm quality:release`). On origin/main's scripts the new cases fail: 2 in the first, 6 in the second. One case gives the alert a 20-second re-read schedule and a stuck registry, and fails unless the run ends in under 10 s.

**Expected after merge:** the alert step takes a few seconds in every run with a hand-off: about 15 to 25 s less in a run with nothing absent, and 93 to 266 s less in a run that waited.

**Regression watch:** an alert step of 60 s or more in a job whose verify step ran to its end. The alert's log line `release state: as verify-released.mjs read it this job` is absent when it read the registry itself.
