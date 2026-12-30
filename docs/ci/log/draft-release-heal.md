### E-draft — Heal an orphaned release tag within the hour, not at the next merge
**Date:** 2026-12-30 · **Ticket:** FUT-9564 · **Status:** Draft — selftest proof; live check pending after merge
**Mechanism:** release heal (release-watchdog → `cd.yml` dispatch) · **Status:** Open — not a decision; verdict at the first real orphan after merge, or on 2027-01-31 if none occurs. Revert if a tag gets more than 3 heal runs, or two releases run on main at once; rollback is reverting this PR (or setting the repository variable `RELEASE_AUTO_RECOVER=false`, which stops both the dispatch and the deletion at once).

**Question:** can a package whose publish failed get its version re-cut and
published within the hour, with nobody merging anything and nobody deleting a
tag by hand?

**What changed:**
- `release-watchdog.yml` gains an hourly cron (`17 * * * *`) beside the daily
  one, a `dry_run` input on `workflow_dispatch`, and a new step that runs
  `scripts/release-heal.mjs` with `if: always()` between the verify step and the
  alert step. `actions: write` is granted on its one job, nowhere else. The
  alert step runs on the daily schedule and on a dispatch as before, and on the
  hourly schedule only when the heal reports `alert=true`.
- `scripts/release-heal.mjs` (new) finds the orphans with `releaseState()`, and
  makes ONE `workflow_dispatch` per run of `cd.yml` on `main` with `tag=<tags>` when the
  three guards pass: the Release is at least `RELEASE_ORPHAN_MIN_AGE_MIN` old (no
  Release counts as old enough), no `cd.yml` run on main is anything but
  `completed`, and the tag has had fewer than `HEAL_MAX_ATTEMPTS` (3) heal runs.
  It deletes nothing.
  `RELEASE_AUTO_RECOVER=false` dispatches nothing; `RELEASE_HEAL_DRY_RUN=true`
  prints the decision and sends no POST.
- `cd.yml` gains `workflow_dispatch` with a `tag` input, the run title
  `CD heal <tags>`, and `|| github.ref_name` beside every
  `github.event.workflow_run.head_branch` (concurrency, `RELEASE_BRANCH`,
  checkout), so a heal run joins `cd-main` and queues behind a merge's release.
  The job's `if` admits a dispatch only on `refs/heads/main`; a pull request's CI
  still never releases. On a dispatch the Announce step keeps only the healed
  tags, so it does not re-announce the last merge's.
- `ageMinutes` and the min-age parsing (`orphanMinAge`) moved into
  `scripts/lib/release-state.mjs`, so the script that deletes and the script
  that starts the deletion share one guard.
- `scripts/release-alert.mjs` reads the `HEAL_EXHAUSTED` hand-off and names the
  tag, the failed heal run and "the next merge's CD will still re-cut it" in the
  issue body and in the headline (the part Slack and the commit status carry).
- Both workflows pass `vars.RELEASE_AUTO_RECOVER` to their healing step, so one
  repository variable turns both off.

**Why:** `scripts/recover-orphans.mjs` already heals an orphan, but only as the
first step of `cd.yml`, and `cd.yml` only runs after a merge's CI. On
2026-12-30 CD 52797624177 (8ce61197) failed at 17:21Z on
`npm publish @12-apps/tenant@1.27.1` (sigstore `TLOG_CREATE_ENTRY_ERROR` 409).
`tenant-v1.27.1` stayed orphaned until the next merge's CD (e32b5f7b) re-cut it
and published at 18:39Z, about 1h20 later. Two fronts waited on it, and an agent
session could not clear it by hand. The owner asked for it directly: whenever a
release gets stuck, an automatic job deletes it and runs it again.

**Design:** the watchdog DECIDES, CD's `recover-orphans.mjs` DELETES (it stays
the only code that deletes a tag or a Release), up to 3 attempts per tag, one
per hourly run, then an alert. The owner chose 3 over 1 on 2026-12-30 ("Tentar
até 3 vezes", "try up to 3 times"). The attempt record is the Actions run history and nothing else:
each completed `workflow_dispatch` run of `cd.yml` on main whose
`display_title` names the tag (matched as a whole token, so `tenant-v1.27.10`
does not spend `tenant-v1.27.1`'s attempts) counts as one, whatever its
conclusion, so the cap bounds the CDs a tag can start. "First time" for the
hourly alert is "the tag's newest heal run completed after the previous watchdog
run started"; when that cannot be read, it alerts (a repeat over a miss).

**Method and result (local):** `node scripts/release-heal-selftest.mjs` runs the
real script over a fake `git` and `npm` and a stub GitHub API on
`GITHUB_API_URL`, as `recover-orphans-selftest.mjs` does. Before the script
existed it failed 18 checks; with it, 35 checks pass: old orphan + no CD → one
dispatch carrying the tag; a younger Release → none; no Release → a dispatch; a
CD `in_progress`/`queued`/`pending`/`waiting` → none; 0, 1 or 2 earlier heal
runs for the tag → a dispatch; 3 → no dispatch, `alert=true` and the hand-off
naming the newest run; 3 of which one succeeded → still none; the same
exhaustion already seen by the previous watchdog run → `alert=false`; 3 runs for
a look-alike tag → still dispatched; `RELEASE_AUTO_RECOVER=false` → none; `RELEASE_HEAL_DRY_RUN=true`
→ the decision printed and no POST; an unreadable runs list → none and red; a
refused POST → red. Counterexamples: with the age check removed from
`healDecision`, two checks go red; with the attempt cap removed, seven go red,
and with `>` in place of `>=` (a fourth attempt allowed) the same seven; restored,
all pass. `recover-orphans`,
`recover-orphans-age-guard`, `release-alert` and `cd-announce` selftests pass;
actionlint 1.7.7 passes on both workflows (no shellcheck on the machine, so the
inline shell was checked by running the Announce filter by hand).

**How it will be measured live:** after merge, and never by the PR itself:
1. the first hourly run, or a person dispatching the watchdog with
   `dry_run: true`, must log "no orphaned release tags" or a
   "dry run: would dispatch" line, and start no CD run;
2. the first real orphan: the time from the failed CD's end to the heal run's
   publish (target under 90 minutes: up to 30 for the age guard, up to 60 for the
   next :17), against the 78 minutes of 2026-12-30 that needed a merge.

**Regression watch:**
- Dispatch storms: more than 3 `CD heal` runs per tag, or more than one in the
  same hour for the same tag, means the loop guard is not reading the run history.
- Duplicate Slack alerts: more than one hourly alert per exhausted tag; the
  daily 09:00 run still alerts once a day for any orphan, as before.
- A dispatched run racing a merge's `cd-main`: two `cd.yml` runs `in_progress`
  at once on main. The concurrency group must read `cd-main` for both.
- A heal run releases whatever main holds, like any CD run. The "no CD
  running" guard covers a merge whose CD is queued; a merge whose push CI is
  still running is not yet visible to it.
- A heal run's `recover-orphans.mjs` deletes every old orphan, including one
  whose attempts are spent; the guard stops the watchdog dispatching for it, not CD
  deleting it.
