# Handoff · bd:waiter-native-ui-10 · paused 2026-12-24

Orchestrator: agent, session_01EF9cfFGPaq1CjpbHe54Kfg (`10-BD+: UI nativo base garçom`). Repository of the code: 12-apps/shared-packages. Tickets: https://linear.app/12-apps/view/bd-waiter-native-ui-10-94f595d97e5b
Why paused: the owner's order, through the maestro, to finish one front rather than leave several half done, given the weekly quota. It resumes after the quota reset, or sooner if quota is left.

## Finished
22 tickets of the label are Merged. FUT-7241 (the pin raise in future-pay) carries the label and is not this run's: Renovate raises the pins. Last one: #1575 (FUT-8626, FUT-8885, FUT-8937 item 2): merged 2026-12-24 16:10Z as 03323402e04cb533d224529c9959afade88ad9b8, not on npm yet at 16:18Z (6.222.1 is main before it); the version is in the **Released** comment of FUT-8626.

## Left, in this order

### 1. Popover · FUT-8189 + FUT-8190 · one PR, not open yet
- Branch `fix/FUT-8189-popover-notice-and-backdrop`, head 8e292a6ba5b0f927094f628d55d0ba851bd8ac6c, base 1004ad6bb. On origin as `chore/wip-fix-FUT-8189-popover-notice-and-backdrop` (b4b6360c8: the head plus every review report under `.verify/handoff/`, which must not enter the PR).
- Done: both tickets built; round 1 (code, screens) ended and fixed; round 2 screens ended.
- Open, blocking, **R2-ui-F1**: in a library modal, an open `nonModal` notice covers the toasts of a `ToastContainer` written inside that modal (Dialog at 390: 0 of 8 points hidden on main, 8 of 8 here; Drawer right 24 of 24, bottom 23 of 23). A container in the root view is not affected. `LAYERS` in `Popover.layers.native.test.tsx` has no Toast, and `Popover/NATIVE-NOTES.md` line 9 promises the opposite.
- Round 2 code never ran.
- Next: (a) take main in; #1579 renamed `ScrollView` to `FieldScrollView` and `NoRefreshScope` to `OverlayScope`; (b) fix R2-ui-F1 with a test that is red first; (c) the scope added on FUT-8189 from note 47 (a server render with `disablePortal` and a function `anchorEl`); (d) round 2 code, on the whole diff; (e) round 3 for the fix; (f) push, PR, CI, merge. Rounds 4 and 5 are what is left of the cap.
- Rounds 1 and 2 were recorded with no PR. Once the PR is open, record the clean round's end again with `--pr <n>`, then `review-gate.mjs --pr <n> --rerun`.
- Run BOTH kinds, code and screens, in every round. On #1575 screen rounds 2 and 3 were never run; that was a gap.
- Tell contrast and the maestro before touching `provider/PageTheme` or `tokens/`.

### 2. SectionNav · FUT-8916 + FUT-8886 + FUT-8887 · one PR, not open yet · AFTER #1398
- Branch `fix/FUT-8916-section-nav-tender-scrub`, head c8cdbeeb6644e6784ac3c370ef04df57f14d0f42, base 90683cc0a. On origin as `chore/wip-fix-FUT-8916-section-nav-tender-scrub` (42aefe068).
- Done, not reviewed: FUT-8887 (0dd789017, `scrubUrl` the same on React Native) and FUT-8886 (c8cdbeeb6, tap height of the tender amount, 31 to 67 px on web, 29 to 68 on native).
- FUT-8916 is design only. One helper `dimmedInk(theme, grounds)`, web and native, keeps the dimmed ink where it reads at `contrast.text` and else darkens it with `withContrast(…, contrast.text)`. The raised caption is capped to its disc's column with an ellipsis. The count is whole inside the bar at EVERY width and moves in only where it would leave the bar. Full design in the comment on FUT-8916.
- Next: main in after #1398, before shots, build FUT-8916, self-check, round 1.

### 3. Input · FUT-1440 + FUT-8116 · one PR, not started
Scope found while planning is in the last comment of each ticket.

### 4. This run's own small defects · Backlog, not started
- FUT-8954 (P3): AlertDialog and the focus of its own field.
- FUT-8955 (P3): a click on a native overlay's paper presses the card it is written in. After FUT-8190, reusing the `KEEPS_ITS_CLICK` it exports.
- FUT-8956 (P3): an overlay while the iOS keyboard rises.
- FUT-8961 (P4): a mouse hold on a setting's title flips it, browser preview only. On top of #1575.

### State of the open tickets
FUT-8189, FUT-8916, FUT-8886, FUT-8887: In Progress. FUT-8190, FUT-8116, FUT-8954, FUT-8955, FUT-8956, FUT-8961: Backlog. FUT-1440: Todo.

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
- Quota at the pause: 78% (warning), resets at unix 1798455600.

## Reports not on Notion
Delivery reports from FUT-8105 on are local files (Notion writes were refused by the permission mode, this handoff's too). They are in the backup of this handoff.

## Waiting on the owner
Nothing.

## Never
No force-push: the repository refuses it. A branch to be re-cut goes to a new name.
