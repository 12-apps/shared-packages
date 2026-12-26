# Handoff · bd:waiter-native-ui-10 · state of 2026-12-26 20:50Z (this section wins over everything below it)

- **Merged:** #1672 (FUT-8189, FUT-8190 Popover) as fd6d9a406. Nothing left of it.
- **#1674 (FUT-8887)**, head fea3793c7568bb6c7353cd2e6118e0fa00d946db: reviews closed, 0 blocking, recorded. Waits for CI only, then `pr-merge.mjs`, then the ticket to Merged.
- **#1673 (FUT-8954, FUT-8956, FUT-8961)**, head e345f509f337b88ce8767def5757c7fb2a34fcdd: reviews closed, 0 blocking, recorded (reviewed head 3781e5eac; tests and docs only since). Waits for CI only, then merge, then the three tickets to Merged.
- **Order after both merges (owner, 2026-12-26):** FUT-8886 first (own branch from main, commit c8cdbeeb6 only; it WAITS for #1671, another front's PR, to merge: owner, 2026-12-26; the maestro tells when), then FUT-8916 or Monday. FUT-8955 comes after.
- **FUT-8955:** not started. Reuse the `KEEPS_ITS_CLICK` that #1672 put on main. Related, seen in review: a click on a toast's text inside a modal Popover presses the Pressable card around it.
- **SectionNav, paused:** worktree branch `fix/FUT-8916-section-nav-tender-scrub` c8cdbeeb6, backup `chore/wip-fix-FUT-8916-section-nav-tender-scrub`. FUT-8886 is coded, not reviewed. FUT-8916 is design only, held for #1398. On resume drop commit 0dd789017 (FUT-8887 ships in #1674).
- **FUT-9215** (Categorias: marketplace notices become the "N problemas a resolver" chip): new on the label, due 2026-12-28. Not before the maestro's resume message on Monday; then triage and planning first (phase B).
- **Review briefs, round 2 and later:** only the hunks and the lines around them, never a whole file.
- **Agents:** always `run_in_background: false`; one without the Task tools is stopped and replaced.
- **Then:** regression sweep (area notes not filed yet: old `scrubUrl` copies in future-pay pos and motoboy, login kept in caixa-desktop sentry-config, full-width host characters on React Native, Sentry navigation breadcrumbs, 320 px long toasts cut at the top, Autocomplete options under toasts at 390 px, native Dialog with no accessible name), token measurement, final metrics, closing report.
- **Waits on the owner:** the Notion Handoff row (the write was refused by the permission mode).
- Quota last read: 96% at 19:05Z, resets 2026-12-28 11:00Z.

---

# Handoff · bd:waiter-native-ui-10 · state of 2026-12-26 19:45Z (newest first; below it, the pause of 12-24)

Resumed 2026-12-26 18:34Z by the maestro. Quota 96% at 19:05Z, resets at unix 1798455600. No new PR after these two unless the maestro says so.

| PR (shared-packages) | tickets | branch and head | state | next |
|---|---|---|---|---|
| #1672 | FUT-8189, FUT-8190 | fix/FUT-8189-popover-notice-and-backdrop, 4335810a6 | main e0165302b in; R2-ui-F1 and note 47 fixed; round 3 (code + ui) recorded as started, reports in scratch `agent-d19/r3-code` and `r3-ui` | fix what blocks, one push; record both ends (`round FUT-8189 3 end <kind> --pr 1672`, one --findings report per call); CI green; merge |
| #1673 | FUT-8954, FUT-8956, FUT-8961 | fix/FUT-8954-alert-dialog-focus, 3781e5eac | built, 35 native files green, self-check 9/12; no round yet; briefs ready in `agent-d30/r1-code` and `r1-ui` | round 1 (ui start first, then code), fixes, CI, merge |

Merge: `cd /home/user/future-pay; scripts/with-secrets.sh GITHUB_TOKEN -- node scripts/pr-merge.mjs --repo 12-apps/shared-packages --pr <n>`.
Rounds: from the worktree, prefix `GITHUB_REPOSITORY=12-apps/shared-packages`, `/home/user/wt/fp-main-tools/scripts/protocol-metrics.mjs`.
After them: FUT-8955 (reuse `KEEPS_ITS_CLICK`), then FUT-8886 after shared-packages #1671, then SectionNav (FUT-8916, FUT-8887) after #1398; then the regression sweep, token measurement and report.
Defect found, not filed: P4, the native Dialog gives its dialog role no accessible name from its title.

---

# Handoff · bd:waiter-native-ui-10 · paused 2026-12-24

Orchestrator: agent, session_01EF9cfFGPaq1CjpbHe54Kfg (`10-BD⏸+: UI nativo garçom`). Repository of the code: 12-apps/shared-packages. Tickets: https://linear.app/12-apps/view/bd-waiter-native-ui-10-94f595d97e5b
Why paused: the owner's order, through the maestro, to finish one front rather than leave several half done, given the weekly quota. It resumed 17:58Z on the owner's word and paused again 18:07Z, also on the owner's word (to the maestro: tokens will not close every front; keep only what is near its end). It resumes when the owner or the maestro says.

## Finished
22 tickets of the label are Merged. FUT-7241 (the pin raise in future-pay) carries the label and is not this run's: Renovate raises the pins. Last one: #1575 (FUT-8626, FUT-8885, FUT-8937 item 2): merged 2026-12-24 16:10Z as 03323402e04cb533d224529c9959afade88ad9b8, on npm as @12-apps/ui 6.222.2.

## Left, in this order

### 1. Popover · FUT-8189 + FUT-8190 · one PR, not open yet
- Branch `fix/FUT-8189-popover-notice-and-backdrop`, local head 598436e5846a408083b5a8f771e01ac18ce19ccf. On origin as `chore/wip-fix-FUT-8189-popover-notice-and-backdrop` (the head plus the reports under `.verify/handoff/`, which must not enter the PR).
- 598436e58 is `chore: wip`, RED ON PURPOSE: only the tests of R2-ui-F1 (10 of 35 fail in Popover.layers.native.test.tsx). Replace it with real commits.
- Done: both tickets built; round 1 closed; round 2 screens ended; main 1498aac9f merged in as e6f7f8927 (3 conflicts, both sides kept; 11 native files, 201 tests and check-types green on that tree; gates and browser not run on it).
- Open, blocking, **R2-ui-F1**: in a library modal an open `nonModal` notice covers the toasts of a `ToastContainer` or Sonner written in that modal. No fix written. Recipe, file by file, at the top of `reports/D19-resumed.md`: in a library modal `ToastHost` draws through that modal's own portal host; order there: notice -2, toasts -1, all else 0, no Android elevation.
- To check in that recipe: it moves such toasts from the edge of the modal's content to the edge of the window. Compare with the web component before building; on main the native ones sit in the content, so any move must be the web's behaviour and be written in the notes, or the toasts keep their place.
- Then: the note 47 scope on FUT-8189 (server render, `disablePortal`, function `anchorEl`), NATIVE-NOTES, neighbours list, tests, types, gates, stories on a production build.
- Round 2 code never ran. Next round is 3, BOTH kinds, code on the whole diff. Rounds 3 to 5 are left of the cap.
- #1398 shares six files with it (Lightbox, MapPreview, Popover, PickerSheet, ContextMenu, DropdownMenu, `.native.tsx`); the trial at 8e292a6ba conflicts in four (all but Lightbox and Popover). #1398 is paused too, so do not wait for its head: on resume take main in and go on.
- Rounds 1 and 2 were recorded with no PR. Once the PR is open, record the clean round's end again with `--pr <n>`, then `review-gate.mjs --pr <n> --rerun`.
- Tell contrast and the maestro before touching `provider/PageTheme` or `tokens/`.

### 2. SectionNav · FUT-8916 + FUT-8886 + FUT-8887 · one PR, not open yet · AFTER #1398
- Branch `fix/FUT-8916-section-nav-tender-scrub`, head c8cdbeeb6644e6784ac3c370ef04df57f14d0f42, base 90683cc0a. On origin as `chore/wip-fix-FUT-8916-section-nav-tender-scrub` (42aefe068).
- Done, not reviewed: FUT-8887 (0dd789017, `scrubUrl` the same on React Native) and FUT-8886 (c8cdbeeb6, tap height of the tender amount, 31 to 67 px on web, 29 to 68 on native).
- FUT-8916 is design only. One helper `dimmedInk(theme, grounds)`, web and native, keeps the dimmed ink where it reads at `contrast.text` and else darkens it with `withContrast(…, contrast.text)`. The raised caption is capped to its disc's column with an ellipsis. The count is whole inside the bar at EVERY width and moves in only where it would leave the bar. Full design in the comment on FUT-8916.
- Next: main in after #1398, before shots, build FUT-8916, self-check, round 1.

### 3. This run's own small defects
- FUT-8954 (P3) + FUT-8956 (P3) + FUT-8961 (P4), ONE PR. Branch `fix/FUT-8954-alert-dialog-focus`, worktree /home/user/wt/FUT-8954, still at main 1498aac9f: no code, no test. Read and planned only: `reports/D30.md` (the fix for each), brief `reports/D30-brief.md`. First step: items.md, acceptance.md, before shots, then the red test of case 1.
- Shares AlertDialog.native.tsx with #1398.
- FUT-8955 (P3): after FUT-8190 merges, reusing the `KEEPS_ITS_CLICK` it exports. Own PR.

### Not this front's any more
Input (FUT-1440 + FUT-8116): moved to bd:ui-native-dataviews-10 on 2026-12-24 17:18Z.

### State of the open tickets
FUT-8189, FUT-8954, FUT-8916, FUT-8886, FUT-8887: In Progress. FUT-8190, FUT-8955, FUT-8956, FUT-8961: Backlog.

## What #1398 (theme contrast) changes for these
- It gives `theme.contrast.text`, and the third argument of `withContrast` becomes required. FUT-8916 needs both.
- Popover: conflicts expected in Lightbox, MapPreview, PickerSheet, ContextMenu and DropdownMenu (`.native.tsx`).

## Gates skipped
- Popover and SectionNav went to `chore/wip-*` with `--no-verify`. Before any PR: main merged in, the repository's preflight, and a push with the hooks on. Neither branch ever had CI.
- No device or simulator was used anywhere in the run. "Native" screens are react-native-web in Chromium.

## Also open after #1575
- Its screen rounds 2 and 3 were started and never run; round 4 covered the whole range since round 1. Written on FUT-8626.
- Its known limits and cosmetic findings are listed in the PR body.
- Metrics: the final comment is on PROT-503 (2026-12-24 16:17Z, exit 0): US$ 1088.22, 27 PRs, 40.30 per PR; median 9h27 per task; duration 67h20; follow-ups 19 of 21. Of the 19, all come from this run's own work: 5 defects its PRs caused, 14 gaps in what it built; none is an old defect. Of its 52 area notes, 17 are its own and 35 are old defects.
- When the run resumes and merges more, post the final again. The token measurement and the closing report are not done.
- Quota at the pause: 80% at 17:58Z (red), resets at unix 1798455600.

## Reports not on Notion
Delivery reports from FUT-8105 on are local files (Notion writes were refused by the permission mode, this handoff's too). They are in the backup of this handoff.

## Waiting on the owner
Nothing.

## Never
No force-push: the repository refuses it. A branch to be re-cut goes to a new name.
