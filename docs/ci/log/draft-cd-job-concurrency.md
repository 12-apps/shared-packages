### E-draft — Only a CD run that releases holds the release queue
**Date:** 2026-12-31 · **Ticket:** PROT-943 · **Status:** Draft — selftest proof; live check pending after merge
**Mechanism:** release queue (`cd.yml` concurrency) · **Status:** Open. Verdict at the first CD run of a red main CI that arrives while a release runs. Revert if two releases run on one branch at once, or if a green release is cancelled by a run that releases nothing. Rollback: revert this PR.

**Question:** can a CD run that releases nothing still replace the green release waiting in `cd-main`?

**What was measured (the 300 cd.yml runs to 2026-12-31):** the `concurrency` group sat on the workflow. Every CI completion on main starts a CD run, and a red or non-push CI's run, whose `release` job the `if` skips, entered the group all the same. A group keeps one pending run, so 7 times a non-releasing run displaced a pending green one. In 3 of them a newer green run took the slot back. For example, skipped run 52672072627 (red CI 52668289214, 03:34:42Z) cancelled the pending green 52672007605 at 03:34:44Z, then stayed pending until the running release 52668995071 ended at 03:40:13Z. That wait is what shows it held the group. None of the 7 delayed a release, because each running release had already checked out a head that held the displaced commit.

**What changed:** the `concurrency` block moved from the workflow to the `release` job, with the same group (`cd-${{ github.event.workflow_run.head_branch || github.ref_name }}`) and `cancel-in-progress: false`. The heal dispatch still resolves to `cd-main` and queues behind a merge's release. `queue: max` was considered and not chosen: every pending run would run in turn, most would find nothing new to release, and red-CI runs would wait in the queue only to skip.

**Proof before merge:** `scripts/cd-concurrency-selftest.mjs` (in `pnpm quality:release`, run by CI's `Release Scripts` job) fails 7 of its 8 checks on origin/main's cd.yml and passes on this one.

**Live check after merge:** GitHub's docs do not say whether a job skipped by its `if` enters a job-level group. The check is that while a release runs, a red CI's CD run ends `skipped` within seconds instead of waiting `pending`.

**Regression watch:** a `concurrency:` at the workflow level of cd.yml, or a release-job group that a heal dispatch does not resolve to `cd-main`. `scripts/cd-concurrency-selftest.mjs` fails on either.
