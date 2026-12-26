# Plan: bd:waiter-native-ui-10 (2026-12-21)

Agent pool: max 2 concurrent / 16 implementers total, plus non-author reviewers per round
merge protocol: Sim (standing answer)
18 tickets (16 + FUT-1440 and FUT-7379, the bug parts split out of FUT-7630), 16 deliveries, about 37 h on the tickets' scale.
Repo: 12-apps/shared-packages for D1-D15, 12-apps/future-pay for D16. Squash titles are feat(...)/fix(...): a refactor commit publishes nothing.

| code | tickets | what | branch | h | model | after |
|---|---|---|---|---|---|---|
| D1 | FUT-7877 | outlined Input + event adapter + label tap (FUT-7268 dropped by the owner) | feat/FUT-7877-input-outlined-native | 2 | opus | - |
| D2 | FUT-7235 | Drawer + edge-panel base | feat/FUT-7235-drawer-native | 2.5 | opus | - |
| D3 | FUT-7232 | Textarea | feat/FUT-7232-textarea-native | 2.5 | opus | D1 |
| D4 | FUT-7234 | Sheet | feat/FUT-7234-sheet-native | 2.5 | opus | D2 |
| D5 | FUT-7233 | AlertDialog | feat/FUT-7233-alert-dialog-native | 2.5 | opus | - |
| D6 | FUT-7236 + FUT-7237 + FUT-7238 | HeaderButton, Separator, Collapsible | feat/FUT-7236-small-pieces-native | 3 | sonnet | - |
| D7 | FUT-7272 | Popover, anchor helper, non-modal mode | feat/FUT-7272-popover-native | 2.5 | opus | - |
| D8 | FUT-7239 | Tooltip | feat/FUT-7239-tooltip-native | 1.25 | sonnet | D7 |
| D9 | FUT-7277 | SectionNav, bar | feat/FUT-7277-section-nav-native | 3 | opus | - |
| D10 | FUT-7240 | tender-split (money) | feat/FUT-7240-tender-split-native | 3 | opus | - |
| D11 | FUT-7230 | realtime | feat/FUT-7230-realtime-native | 1.5 | sonnet | - |
| D12 | FUT-7231 | observability root | feat/FUT-7231-observability-native | 2 | opus | - |
| D13 | FUT-7630 | native Form + label | feat/FUT-7630-form-native | 2.5 | opus | D1 |
| D14 | FUT-1440 | ref/maxLength reach the input (bug) | fix/FUT-1440-input-attributes | 1.5 | opus | D1 |
| D15 | FUT-7379 | dark raised-surface overlay (bug) | fix/FUT-7379-dark-raised-surface | 2 | opus | D2, D4, D5 (same files) |
| D16 | FUT-7241 | pin bump, patches, ledger | chore/FUT-7241-native-pin-bump | 2.5 | sonnet | D1-D15 on npm |

Order (2 at a time, a free slot takes the next line; D13, D7 and D8 first because other fronts wait on them): D1 D2 · D13 D7 · D8 D3 · D4 D5 · D6 D9 · D10 D11 · D12 D14 · D15 · D16
D15 also measures the seven outlined-label sites of FUT-7879 (its duplicate), before and after.
A dependent delivery is stacked on its parent's branch if the parent is not merged yet.

Contract before code (money): D10. The web's math cases run against the native build, same cents; math.ts stays the single copy.

reusable: yes -> @12-apps/ui (D1-D9, D13-D15); @12-apps/payments-frontend (D10); @12-apps/realtime (D11); @12-apps/observability-frontend (D12)
reusable: no (a pin bump) D16

On hold: D16 waits for the npm releases of D1-D15. No ticket waits on the owner.
Shared files (entries.native.json, package.json exports, NATIVE.md): on conflict keep every line, rerun exports:sync and native:ledger. Parallel fronts (bd:ui-native-*) touch them too.

## Spawning (from 01:13Z on)
Every spawn: `run_in_background: false` (a background agent has no Task tool) and the words USE THE TASK TOOL plus the Tests: block in the prompt itself. Still no Task tool in a foreground spawn → tell @parent, file a PROT ticket.

## Contrast rule (relayed by the maestro 02:18Z, owner's answer to the listas front)
"cor é parâmetro, contraste é parâmetro a lib eh reusavel. contraste deve ser calculado, não cor fixa. contraste deve respeitar o parâmetro declarado do tema. contraste sempre definido no tema"
Ink over a colour is calculated against the contrast the theme declares. No second mechanism; D15 (FUT-7379) and any contrast fix wait for what the listas front (session_01EF9cfG8XqpimRNyjCMAV6B) lands. Light contrast seen in D1 (warning 3.11:1, focused label 4.47:1) belongs there: check at E19.
- D1 on npm: see 6.158.0 (02:1xZ)
| D17 | FUT-8116 | native Input and InputOTP browser focus outline (follow-up of FUT-7877) | fix/FUT-8116-native-input-outline | 1 | sonnet | D3, D13 (same files) |

NATIVE.md merges (maestro 08:30Z): merge main with --no-commit, run native:ledger, check with native:check, then commit the merge. A ledger fix in a commit after the merge counts as a change after the review and pr-merge refuses it. Two branches adding a row can merge with no conflict and a wrong count.

Added 2026-12-22 (post-merge round of D7): D18 FUT-8191 fix/FUT-8191-notice-position 1 h, no blocker, by D7's agent; D19 FUT-8190 fix/FUT-8190-popover-backdrop 1 h, after D2; D20 FUT-8189 fix/FUT-8189-notice-in-dialog 2.5 h, after D2. FUT-7344 (front fechar) is D20's first likely caller. Slots: D18 takes the next free slot, then D8.

On hold (maestro 2026-12-22 15:52Z): D15 FUT-7379 is NOT started; the listas front took FUT-7182 (contrast), same cause. The maestro says whether listas takes it over or we verify it after its fix.
- candidates (on main, no caller): web nonModal Popover with a virtual/function anchorEl throws on the server; nonModal+disablePortal notice opening with its modal parent lands off until a resize (agent-d18/r2-code/report.md)

## To file at the sweep (from FUT-7239 R1 code)
- F5: native RowButton and Toggle drop onLongPress/onPressIn/accessibilityHint, so a Tooltip on them never opens (one ticket, on main).
- F6: Tooltip trigger as small as its child, under the 40 px target; the web has the same.
- native-parity.mjs counts only per-story native-skip tags, a file-level tag counts as "runs" (F7).
FUT-8191 R2 clean (code+ui) at 08556024; PR waits for a slot (3 open: 1365, 1440, 1442).

- 17:3xZ D8 R1 ui: U-1 + U-3 (web light tooltip in dark) being fixed in the PR. To file at sweep: native-parity.mjs storyCounts ignores native-skip on a file's meta (Tooltip 33|0, really 30 skipped; TableFilter same on main).
- D13 dry run 17:3xZ: #1442 dirty; checks "Major approval" and "Breaking change" cancelled on ba343cae: look at them after the take-in.
- 18:4xZ D8 head b9b24f97 (R2 code fixed; rule = property takesNoPressWith). With the R2 ui findings also send: enabled Checkbox/Switch with only onChange gets an extra focusable wrapper (tab stop on web, reads over the control on device), and off Checkbox/Switch wrapper loses role+checked. Then R3 base 05e00486. Overlap: Checkbox.native.tsx import vs FUT-7630. Merge D8 after D13.
- Sweep candidate: native Avatar loading: spinner layer covers its Pressable, a pointer tap never reaches onClick (keyboard does).
- 19:5xZ #1442 goes LAST (after #1423 #1424 #1365 #1440 #1425 #1420 #1450). Patches in agent-d13/inline-level/patches. Chose fix A (optional 3rd arg) + plain statics; NEW follow-up delivery D21 right after #1442: FormLabel names a native Textarea + inline level of laid-out Box controls (draft agent-d13/inline-level/followup/draft.md → adversarial review → ticket-file).
- FUT-7268 closed Duplicate of FUT-7877.
- #1365 pushed 57dcf8d0, waiting CI.

## 22:20Z order change (maestro)
- D6 (FUT-7236+7237+7238) is the next NEW delivery after D8 and D5; only PM-1 and the Form's post-merge round come before. If HeaderButton delays it, split it out.
- As npm serves each of FUT-7630, 7239, 7233, 7237, 7238: one line to @parent with version + gitHead.
- D15 (FUT-7379) left this burn-down (bd:ui-contraste-10); board row closed.
- 22:45Z: 3 agents until quota reset (~02:00Z), then back to 2. D23=FUT-8105 (after D8). Colour only via the color prop.
- 22:47Z Tooltip: main (965c6e32) goes in BEFORE round 4, so no source change follows the review; then mk-review.sh d8 round 4 from base 2a1c77d4 on the new head.
- 23:2xZ D22 = FUT-8446 filed (PickerSheet + MapPreview claimFocus), d22.md written, planning comments on 8446 and 8442. Starts with the Drawer agent a311d7b0da47abb0a at the first free implementer slot.
- FUT-7630 on npm 6.186.0 @6d061f5f, sent to maestro. Sweep candidates from its agent: empty native Select shorter than web; complex-form story 10px too wide at 320/390 (remeasure).
- PROT idea: wip-backup covers only the repo at the session's cwd; a front working in shared-packages worktrees from a future-pay cwd had no backup at red quota (found 23:48Z 22/12, nothing lost).
- 23:57Z OWNER via maestro: 3 agents always busy, no idle slot (order 7236, 7234, 7231, 7240, 1440, 8442; follow-ups 8446/8442 first by their agents); 4 h open-PR rule lifted until the reset, --force "owner 2026-12-22 23:55Z: 4 h open-PR rule lifted for maestro F's fronts until the quota reset"; protocol-metrics start runs with cwd = the delivery worktree; max 4 open PRs, red/conflict rules stay; merges first: Tooltip; pr-wait runs INSIDE the shared-packages worktree. After the reset: 2 agents, rule back.

## 04:52Z: quota reset (0%, read by me at 04:47Z). Pool now
2 implementers at a time, at most 3 open PRs (4 open now: 1476, 1480, 1486, 1489). No new PR until two merged; new tickets may start once an agent slot is free. Merges first.

Sweep candidates added 07:12Z: F8 (AlertDialog: last button below the edge at 320x568 with a 7-line title and two-line labels; web on main cuts it, agent-d5/r2-ui/report.md); [DONE: commented on FUT-8236] UI-6w (web CollapsibleTrigger text black on dark, agent-d6/r2-ui/report.md; search FUT-7151 children and bd:ui-contraste-10 first).
Sweep candidate 07:50Z: R3-UI-2 (native Separator length={0.5} breaks a label by 0.016 px, no caller; cosmetic, probably not filed).
F9 (FUT-7233 r3 ui) is the same as the F6+F7 ticket candidate (native modal loses focus return with a child autoFocus): add its evidence there.
Sweep candidate (FUT-7233 r3 code): native Dialog paper takes the whole window height on a device (growing scroller under maxHeight 100%): feedback/Dialog/Dialog.native.tsx:53, DialogParts.native.tsx:233, on main since 43ce1aca2c; also check layout/Drawer/DrawerBody.native.tsx:173. Modelled only as a minimal scene. Fix = explicit flexGrow 0 (ScrollView's own base style grows).

- R4-U1 (AlertDialog native, FUT-7233 r4 ui): in a window 300 px high or less the question opens with its focused confirm partly or wholly out of view; cause columnMinHeight in AlertDialogBody.native.tsx after the focus scroll; evidence agent-d5/r4-ui/tap.log; ticket at the sweep.
- native Dialog paper ticket: also check DropdownMenu.native.tsx:191 (r4 code FUT-7233), with DrawerBody.native.tsx:173.
- FUT-7234 r1 code F3: native Sheet types refuse web props future-pay callers pass (swipeable, calc() maxHeight, string borderRadius, min() width, showOverlay, closeOnOverlayClick, closeOnEscape). Decided: types stay as the ticket says; FUT-7849 / FUT-7241 changes those call sites. Tell @parent with the merge.
- Native Dialog paper fix: this PR's `hug` in DrawerBody.native.tsx looks usable for the Drawer's auto-height panels too.

## 2026-12-23 12:28Z, owner's order relayed by the maestro
All protocol improvements stop until the owner says otherwise: no protocol text, no new PROT ticket, no protocol script change, no proposal to the owner, by this session or its agents. Step 20's "protocol ideas -> PROT tickets" is skipped; findings stay in this file. Protocols in force and deliveries go on. Put this line in every new brief.
- FUT-7234 U1 (r1 ui, on main too): DropdownMenu inside a Drawer/Sheet closing leaves focus on the overlay X, not its trigger. DropdownMenu.native.tsx:84-94. Same as F6+F7+F9 one ticket.

## Tooltip post-merge round (FUT-7239), 14:35Z
code: 5 findings to file as ONE follow-up (C1, C2, C3, C4, C6: the off-control wrapper of Tooltip.native.tsx), C5 cosmetic. Report agent-d8/r6-code/report.md. Author ad7d15d7358f198b1 implements it. File after the ui review returns; then the `**Post-merge round**` comment.

## FUT-7236 post-merge round, 14:57Z
code: 1 finding to file as follow-up: R5-C1 native Separator color error.main / common.* draws no line (author ac69dc118cfd307d5). R5-C2 (same on main): Tooltip around HeaderButton never opens; join the existing Tooltip-hint sweep ticket (Toggle/RowButton/Link/Panel/TargetCard drop onLongPress). R5-C3 cosmetic. Unknown: Select list left open while its Collapsible closes, on a device.
FUT-7236 post-merge ui (15:10Z): 0 blocking; R5-UI-1 same as main: open native Select list shrinks to a 32 px strip when its field is hidden and the page renders again (OptionList.native.tsx:103-110 accepts width 0, 47d6e8b11 FUT-7806); evidence agent-d6/r5-ui/report.md, s-tick.png. SWEEP candidate (search first).
FUT-7239 post-merge ui: 0 findings.
Filed 15:20Z: FUT-8625 (D24, Separator colours, 1 h, sonnet, agent ac69dc118cfd307d5), FUT-8626 (D25, Tooltip off controls, 4 h, opus, agent ad7d15d7358f198b1). Order now: 8105, 8625, 8626, 7231, 7240, 1440, 8442, 8190, 8189, 8116, 7277, 7241 last.

Sweep candidates from FUT-8442 r1 ui (both on main too): U-1 native Input with `label=""` has no accessible name, the web takes the FormLabel's; U-2 native Box ignores `display="none"`. Evidence: agent-d21/r1-ui/report.md.

Sweep candidate (main, FUT-7826 area): DayRuler native story data-display-dayruler-tests--drag-creates fails at 390 px, 4 of 4 on main 8fcbc86e0 too, passes at 1280. Evidence agent-d21/r2-ui/report.md.

## OWNER'S RULE on defects found (12-23, relayed by the maestro 17:24Z; replaces the sweep's "file everything")
- appearance only, already on main, outside our diff: a line under "area list" in the report, NO ticket; on our own diff: a note in the PR (owner, ~18:25Z)
- small bug already on main (P3/P4): NO ticket; list it in my report under "area list" (the maestro says where the list lives)
- serious bug already on main (P0-P2): ticket at once
- caused by this burn-down: ticket, fixed before the burn-down ends

## 17:49Z OWNER via maestro (choice in maestro C's question box): FUT-7241 goes to the Mesa session; not ours any more (ticket and label untouched, handover comment posted).
ORDER NOW (maestro 17:50Z): #1489, #1532 merge; then FUT-8105 + FUT-7240 together, FUT-7231, FUT-7277; then 8625, 8626, 1440, 8190, 8189, 8116. FUT-8105 blocks FUT-7241 (relation added).
- AREA (small, pre-existing, FUT-8105): dark theme native stories Button LoadingStates and Switch Variants nearly blank, canvas stays white
- AREA (small, pre-existing, FUT-8105): dark theme native DropdownMenu Default story draws item icons black on dark paper
- D10 decision 12-23: portability gate opened for payments/frontend *.native files only (ticket scope; card-terminal precedent #1485); say it in the final report
- AREA (small, pre-existing #566, FUT-8105 R1-ui-1): native Switch longer off label (NÃO) runs past the track's right edge; the M of SIM shows beside the thumb
- AREA (P4, pre-existing, FUT-7233 PM-C1 = second case of F7): a dialog opened from a native DropdownMenu item starts focus on the X under react-native-web (DropdownMenu.native.tsx:89-96)
- AREA (pre-existing, react-native-web): two separate dialogs in a row end with focus on body
- AREA (pre-existing, read only, unproven): keyboard-overlap.native.ts:85,112 a modal mounted with the keyboard up starts at overlap 0
- AREA (pre-existing, read only, unproven): iOS may refuse a sibling Modal opened while another is up; RN 0.83.1 does not retry
- OURS, ticket at the sweep and fixed here: R4-U1 (native AlertDialog, window 300 px high or less opens with the focused confirm out of view; AlertDialogBody.native.tsx columnMinHeight)
- 19:36Z: 26 AREA notes added with ticket-file --note (notes/*.out hold URLs and ids). Section 5 ruling by ONE fresh reviewer at the end. New ones: add the turn they are found.
- 12-23 20:00Z for the notes ruling: note 27 added (Select 28→40 px). Correction to the focus-return note (popups list): in real Chromium a dialog opened from a native menu item starts on the WANTED button, not on its X (jsdom only); the focus landing on body after closing is real. Source agent-d5/pm-ui/report.md.
- FUT-8105 merged dc38f65a0; FUT-7233 post-merge round done, no follow-up; old F4 (Select in dialog) is fixed by #1443.
- R4-U1 draft at r4u1/ticket.md: needs the adversarial reviewer (Gate 2) at the next free slot, then ticket-file with P3 + bd: label.
- 20:45Z: ui 6.210.0 served (dc38f65a0). #1540 (feat ui) is on main, unreleased → 6.211.0. FUT-7240's floor >=6.211.0 is right only if #1553 is released in the same run as #1540; if 6.211.0 is served before #1553 merges, raise the floor to >=6.212.0 in the last push. Recheck at every push and at merge.
- FUT-7240 r1 code: CODE-1 floor (blocking), CODE-2 no test for price 0 (old gap, web file), CODE-3/4 cosmetic. formatToParts also in discounts, i18n, DateRangePicker, report-builder, shift: not reached by a native screen, no note. Note 28 added (gate).
- 21:05Z notes 29 (faint captions), 30 (444,404) added. FUT-7240 r1 ui: F1 contrast, F2 cut amount at 320, F4=CODE-1 floor; package cycle warning being checked by a143741a.
- FUT-7231 r1 first answer: native ./report leak is P4, no reporter is bound in future-pay today; pos and motoboy scrub in beforeSend. HANDOVER FOR FUT-7241: bind the reporter through the NEW ROOT, or scrub in the reporter; an ApiError carries its `body`.
- Not noted (small, vague): Input edge-cases story 18 px overflow at 320; web confirm label 4.47, change line 4.37; Input warning tone 3.11 → add to the contrast note's ruling.
Filed 22:0xZ: FUT-8786 (D26, native AlertDialog focus out of view in short windows, CAUSED BY #1489, 3 h, opus). After FUT-7277, with the 8xxx fixes. Area note 33 on FUT-8692 (web AlertDialog clips a long question).
- 22:20Z note 34 (tender amount field 29-30 px). FUT-7240 r2 ui clean (0/0), code review running (a3c693ace21781e83). ui 6.211.0 on npm: #1553 floor ok.
- 22:23Z FUT-7240 r2 code: 1 blocking (R2-1 ui floor, #1530 took 6.212.0). Maestro: no merge holds; split ui Input part into its own feat(ui) PR first (branch feat/FUT-7240-input-align-weight, worktree FUT-7240-input, implementer a143741a), then #1553 takes main, floor = that npm version, round 3. FUT-7231 merged 909bb4725; handover file agent-d12/handover-7241.md to post on FUT-7241 when npm serves; report agent-d12/delivery-report.md needs NPMVERSION. FUT-7277 implementer a1d403e0cda61596b on 909bb4725.
- 23:01Z FUT-7231 on npm 2.7.0; handover commented on FUT-7241.
- 23:45Z #1562 r2 code 0 blocking; when #1553 takes main, keep #1562's Input files (theirs), CODE-4.

2026-12 24 00:05Z #1562 merged 869e688e4; metrics posted (20de22e9). FUT-8625 (D24) started in the slot free while npm publishes.

00:07Z hand-over on FUT-7241: bump takes the first clean ui (with #1557), never the bare floor of #1553.
00:18Z FUT-7277 steps 1-15 verified (exit 0), head f045f9c33; PR being opened. Its P4 (wiring gate names payments-e2e once dist exists) = already known. P3 contrast (warning Badge 3.11, text.disabled 2.68, both builds, default light theme): check the notes list for a duplicate before adding an area note.
00:25Z PR #1563 open (FUT-7277); round 1 ui+code started on f045f9c33
00:33Z FUT-8625 head a6e04fd2e: code verified (44/44 rerun by me), log fix + PR by its author; review briefs r1 written
00:36Z PR #1564 open (FUT-8625, a6e04fd2e). Next free slot: its round 1 ui then code. Open PRs of ours: 1553, 1563, 1564 (the cap).
00:38Z FUT-7277 r1 code end recorded: 2 blocking (missing tests), 2 cosmetic. a1d403e0 fixing locally, no push until r1 ui ends. Next free slot after ui: FUT-8625 r1.
00:45Z npm serves #1562; next free slot = a143741a (#1553 part B), then FUT-8625 r1
00:52Z a143741a resumed on #1553 part B (floor 6.214.0)
00:58Z FUT-7277 r1 ui end recorded (0 blocking); R1-ui-1 ruled not blocking (same on main, note 37 on FUT-8699). r2 started on 71c2ad62c (unpushed): code a1073755d9d3db417 now, ui sample after. Merge with main fc173d464 is clean.
01:01Z FUT-7277 r2 code end: 0 blocking. Report's proof lines moved out of Closed (orig kept). r2 ui sample a0878fa154dc0b67a.

- 01:07Z 12-24: FUT-7277 round 2 ui+code end recorded on 71c2ad62c, 0 blocking. Both reports listed R1-code-2 more than once: extra lines moved to "Proof of the closed items", .orig kept. Note 38 (rail contrast 3.94 dark) on FUT-8691, comment d304a533. a1d403e0 resumed: main in, push, CI, merge.
- 01:10Z 12-24: #1553 part B pushed at 579e2649e (one payments line, ui = main fc173d464). Range floor is not a no-review kind and closes blocking R2-1, so round 3 runs: ui start recorded, af8e7337 (8 entries); code brief ready in agent-d10/r3-code. Main now 55c7f5544 (#1556, #1542), no conflict: recheck merged tree before the merge.
- 01:11Z 12-24: hourly sent to the maestro; next ~02:11Z; 3-hour metrics ~03:00Z with guard logs.
- 01:18Z 12-24: FUT-7240 round 3 ui end recorded, 0 blocking, widths 320/390/1280/1920. Round 3 code started: a06c7932 (8 entries). Main 55c7f5544: #1542 edits the native Input, reviewer checks the merged tree.
- 01:21Z 12-24: FUT-7240 round 3 code end recorded, 0 findings; merged tree with 55c7f5544 ok (66 native). CI 19 ok, 3 skipped, 3 running. a143741a resumed for gate + merge. #1563 pushed at 827302ceb.
- 02:10Z 12-24: #1563 MERGED f4ac83805 (02:06:51Z), CI 23 ok 4 skipped. #1557 (FUT-8639) merged 3a299decf. npm ui 6.215.0 = 5ee738115; next release should carry both. FUT-7245 hand-over comment posted; local delivery report written. FUT-8625 round 1 ui start recorded.
- 02:11Z: quota 47% (event 01:56Z), normal, close to 50%: at warning re-read after each task.
- 02:14Z 12-24: #1553 MERGED 68520a10e (02:12:47Z), CI 24 ok 3 skipped; no post-merge round (no code after round 3). npm payments-frontend to be read. FUT-8625 round 1 code start recorded.
- 02:18Z: d26 brief + worktree FUT-8786 (base 68520a10e) prepared; starts at the next free slot, then FUT-8626 (ad7d15d7).
- 02:2xZ: FUT-8625 round 1 code end recorded, 0 blocking, 2 cosmetic. D26 (FUT-8786) implementer spawned.
- 02:23Z 12-24: FUT-8625 round 1 ui end recorded, 0 blocking. Note 39 (web Separator long label). a6b6d4a6 resumed: gate, merge.
- 02:28Z 12-24: #1564 MERGED ed79778df (02:26:17Z), CI 23 ok 4 skipped. FUT-8626 started: ad7d15d7, worktree FUT-8626 on ed79778df. No open PR. npm still ui 6.215.0, payments-frontend 3.102.0.
- 02:28Z: main CI red on 3a299decf (#1557): payments refund-sibling-reread 5 s timeout, not ours; line on FUT-3141. f4ac83805 unit tests green, native harness running.
- 02:35Z: answered the maestro (four tickets, no owner choice; estimate 11-12Z without the ruling's tickets). Ruling brief ready at ruling/brief.md: takes the next free slot, before 1440/8190/8189/8116. FUT-8189: FUT-7804 merged (PortalHost in each modal), left = notice uses it by itself.
- 02:51Z: 3-hour metrics posted (US$ 897.29, 22 PRs, 40.79/PR, median 9h27) and sent; next ~05:50Z. Memory watch bgfuj6fq4 to ~04:45Z, idle watch b931ezfuv to ~04:38Z.
- 02:59Z: npm ui 6.216.0 + payments-frontend 3.103.0 (451b9f434) carry #1557 #1563 #1553 #1564; maestro and the bump session have them. D9, D10, D24 closed.
- 03:0xZ: ruling reviewer a76a5e496473a1304 working (39 notes, entries #3198-3238). FUT-8626 steps 1-15 verified and recorded, head 96edbad36, diff read, 2 shots opened. NEXT for ad7d15d7 (needs a slot): cover CepField + PhoneInput too (same cause as case 1, caused by our #1480, so in this PR), test red on base, NATIVE-NOTES line fixed; then push + PR; then round 1 ui + code. Its P4 (Tooltip stories without a surface in dark) is ours (#1480): appearance in stories, compare with note 15's ruling.
- For FUT-8626 reviewers: Android `Held` extra View and children with flex/fullWidth; SettingToggle save error lost on Android when disabled (acceptance "no text is lost"?).
- 03:3xZ: FUT-8786 steps 1-15 verified, head 72323108b; a628184c resumed to push + open the PR; r1 briefs written (agent-d26/r1-ui, r1-code). Ruling 13/39: run's = 02 05 06 08 11.
- 03:3xZ: PR #1571 (FUT-8786) open, r1 ui start recorded, reviewer a0a5d8cbd87c09ca0. Ruling 26/39: run's = 02 05 06 08 11 22. Next slot (when the ruling ends): FUT-8786 r1 code, then ad7d15d7 (CepField/PhoneInput).
- 03:35Z 12-24: ticket drafts written: ruling/tickets/t1..t6, add-8116.md, add-8189.md; review brief ruling/t-brief.md (reviewer at the next free slot, then ad7d15d7 for FUT-8626). New hour sent to the maestro: 16:00-18:00Z. After filing: `--reply` "Ticket: FUT-n" under notes 02,06->t1; 05,04->t2; 35,37->t3; 08->t4; 34->t5; 32->t6; 11->FUT-8116; 22->FUT-8189.
- 03:30Z REGROUPED (maestro asked): 6 PRs left. (1) 8786 #1571; (2) 8626 + t4 in ONE PR (ad7d15d7: CepField, PhoneInput, then the six live controls); (3) t1+t2; (4) 8190+8189+note 22; (5) 1440+8116+note 11; (6) t3+t5+t6. Hour sent: 13:00-15:00Z.
- 03:3xZ: FUT-8786 R1 code end recorded: 2 blocking (F1 late title scrolls again; F2 focused field outside the dialog stops the reveal). Both accepted. a628184c fixes them TOGETHER with the ui findings, when the ui round ends (slot). Ticket drafts reviewer abde58fb91f64b256 running (#3315-3323). Agents: a0a5d8cb + abde58fb.
- 03:45Z: drafts review 1 done (4 NOT OK), all findings applied by ruling/fix.py; round 2 by abde58fb91f64b256 at the next free slot (t2,t3,t4,t6 + check of the edits in the others), then file. ad7d15d7 RUNNING on FUT-8626 (CepField/PhoneInput + live controls t4); t4's number goes to it for the PR. Agents: a0a5d8cb (8786 ui) + ad7d15d7.
- FUT-8786 R1 ui end recorded: 2 blocking (same as code). a628184c RUNNING the fixes (local, no push), then round 2 ui + code with FRESH ui reviewer. Its "Defects found": story markup only / stated limits, nothing noted. Next free slot order: 8786 round 2 > drafts check 2 (abde58fb) > 8626 round 1. Agents: ad7d15d7 + a628184c.
- 04:3xZ: FUT-8626 head 148b9d9af, I read the whole diff since 96edbad36: fine. Its "Defects found" 1-3 (BoxLink `to`, UploadButton, ON Switch/Checkbox/RadioGroup/Select) = same cause of our Tooltip → SAME PR (ad7d15d7 at the next slot, t4 draft gets them); Chart plot and Carousel slides keep their own hold (documented). HeaderButton testID too. Story page surface in dark: appearance, not noted.
- abde58fb91f64b256 RUNNING drafts check 2. Slots: a628184c + abde58fb.
- 04:4xZ: filed + planned FUT-8883 (t1), 8884 (t2), 8885 (t4, in the 8626 PR), 8886 (t5), 8887 (t6); scope added on 8116, 8189; `Ticket:` replies posted for notes 02 04 05 06 08 11 22 32 34. LEFT: t3 SectionNav (needs its last verdict: abde58fb, 1 min, at a free slot; then file, plan, reply notes 35 and 37).
- FUT-8786 fixes at c04e68da (local, unpushed; diff read). R2 ui start recorded, reviewer aa49ce645ed35b1b5 (57 entries #3346-3402) RUNNING. NEXT free slot: R2 code (brief agent-d26/r2-code/brief.md; record start first). Agents: ad7d15d7 (8626+8885, its last controls) + aa49ce64.
- Main moved: #1558 #1455 #1569 #1566 after 451b9f434.
- 05:1xZ: compaction. R2 code reviewer af35dc97 STARTED (8786). FUT-8626+8885 last diff (99c6e2ad1, de3598e7d) READ: fine; surfaces-d25.txt has the live controls. NEXT free slot (after an 8786 review ends): ad7d15d7 pushes + opens PR with round 1 (ui start first).
- R1 briefs for FUT-8626 ready: agent-d25/r1-ui|r1-code/brief.md (head de3598e7d, base 2cbd0db9e).
- 05:2xZ: FUT-8786 R2 CODE ended 0 blocking/0 cosmetic, recorded. Note 40 filed (field behind an overlay; P4, on main): NEEDS A RULING (fresh reviewer, phase E). ad7d15d7 resumed: push + open FUT-8626 PR. Running: aa49ce64 (8786 R2 ui), ad7d15d7.
- PR #1575 OPEN (FUT-8626+8885) head de3598e7d. R1 ui+code starts recorded; code reviewer first, ui reviewer when aa49ce64 ends.
- 05:3xZ: FUT-8626 R1 CODE ended: 7 blocking 1 cosmetic (report agent-d25/r1-code/report.md). Next: R1 ui.
- FUT-8626 R1 ui reviewer a4462bd60e11f0618 RUNNING (49 entries #3470-3518). Fix orders ready: agent-d25/r1-fix/orders.md for ad7d15d7 after R1 ui ends.
- 05:35Z: with-secrets GITHUB_TOKEN exhausted until 06:11:49Z: no round record, merge, why-red before 06:12Z (one try then). Plain gh api works. FUT-8786 R2 ui end may need recording then.
- 05:4xZ: FUT-8786 R2 UI ended 0 blocking (57 entries); RECORD the end at 06:13Z. a628184c resumed: body, one push, CI. 
- 05:55Z: 3h metrics posted+sent (next ~08:50Z). Note 41 filed (AlertDialog focused control out of view, short window; needs ruling with note 40). FUT-8883 covers 'inner autoFocus, close leaves focus on body'.
- 05:56Z: honest estimate sent to maestro: 1571 ~06:45, 1575 ~10-11:30, 8883+8884 ~11:30, Popover ~14:30, SectionNav+8886+8887 ~16:00, Input (1440+8116) ~18:30 = LAST, offered for hand-off; do not start Input before the answer.
- 05:57Z MAESTRO: the honest list IS the plan, in that order. Input (PR6) mine and LAST but CONDITIONAL: ask @parent when PR5 is about to merge (~16:00Z) before starting. Send a line when any hour moves >1 h. Add nothing new to the list.
- 06:31Z MERGED #1571 (8786) 999a32f33; npm not yet served. Worktree FUT-8883 made at 999a32f33, brief agent-d27/brief.md. t3 verdict asked (abde58fb).
- 06:35Z: t3 filed = FUT-8916 (planned, Todo), Ticket replies on notes 35, 37. PR5 = FUT-8916+8886+8887. FUT-8883 implementer ab6383b5eef2cc835 RUNNING (#3519-3541). Running: ab6383b5 + a4462bd6 (8626 R1 ui). Watch npm for 999a32f33.
- quota 58% (06:16Z) = warning: re-read after each finished task.
- 07:10Z: d19.md (Popover FUT-8189+8190+note 22) scope written; make the worktree and brief at the slot.
- 07:08Z: npm ui 6.220.0 carries #1571, sent to maestro. D26 DONE.
- 07:14Z answered the maestro's hourly message; a4462bd6 waits on its sweep (about 800 rows, moving), not stuck.
- 07:40Z MAESTRO MERGE WINDOW: 11:45-12:50Z stays free for #1398 (merges ~12:50Z). FUT-8883+8884 merges before ~11:45Z or after #1398. Between 11:15Z and 13:00Z: tell @parent the minute BEFORE any merge. Merge -> ~25 min main CI -> ~30 min cd.yml.
- 08:0xZ FUT-8883 verified through 15, diff read, briefs r1-code/r1-ui written; implementer opens the PR.
- 07:5xZ PR #1582 open (FUT-8883+8884), R1 ui+code starts recorded; code reviewer first, ui when a slot frees.
- 07:49Z #1575 R1 ui recorded: 3 blocking 2 cosmetic (all in my orders, +items 8-10). Implementer resumed.
- 07:52Z area notes 42 (story crash), 43 (PhoneInput placeholder) added; ruling left: 40-43.
- 07:54Z NEW HOURS sent to maestro: #1575 ~11:20 (else after #1398), #1582 ~13:15, Popover ~16:30, SectionNav ~18:00, Input conditional.
- AGENTS NOW: ad7d15d7358f198b1 (8626 R1 fixes), a9e21ae73baa2a00e (8883 R1 code, 44 entries #3543-3586). Next slot: 8883 R1 ui (brief agent-d27/r1-ui/brief.md, start already recorded), before 8626 R2.
- 08:00Z #1582 R1 code ended 0 blocking 1 cosmetic (F2 comment in paper-hug, do NOT fix unless another code change is made; F1 same as main = note 45). Notes 44, 45 added; ruling left: 40-45. R1 ui running: a42e465547fd09708, 35 entries #3599-3633.
- 08:20Z #1575 R1 fixes back at local 4f253bacd (unpushed); I ruled the settings limit: off settings on Android use the inner switch as the one stop (holdsOwnControlWith android). Implementer resumed. Then R2 = code reviewer first (a02e29501240f9fa6 may be resumed), fresh ui reviewer after 8883 ui ends. pr-body.md must be posted BEFORE the push.
- 08:12Z maestro: metrics due ~08:55Z: burndown --post + both guard logs (2>&1) + TaskList counts + per running agent its entries and whether its prompt says USE THE TASK TOOL.
- 08:2xZ #1575 R2 starts recorded at e43975a8cbf86373e3e39cb112acd493ee0d99ad; code reviewer a02e29501240f9fa6 resumed; ui brief ready (agent-d25/r2-ui/brief.md), fresh ui-reviewer when a slot frees.
- 08:27Z #1575 R2 code ended 4 blocking (F9-F12), 1 cosmetic (F13). R2 ui not run at e43975a8c (code changes): both reviews in R3 on the fixed head. Orders agent-d25/r2-fix/orders.md, implementer resumed.
- 08:30Z MERGE WINDOW MOVED (replaces 07:40Z): no library merge from 12:00Z until #1398 is in (~13:15Z). #1575 before 12:00Z, else after; #1582 after it. Still: tell @parent the minute before any merge 11:15Z-13:15Z+.
08:44Z #1575 R3 ui+code starts recorded at e3a5d4fa8 (rulings a+b accepted). R3 code: a02e2950 running. R3 ui brief ready agent-d25/r3-ui/brief.md, FRESH ui-reviewer when a42e4655 ends.
08:55Z #1575 R3 code: 3 blocking (F14 Label title lost, F15 web cover, F16 prop lists) → orders agent-d25/r3-fix/orders.md, ad7d15d7 fixing; next = round 4 code + ui on the new head (R3 ui start recorded, never run). R4 ui range from de3598e7d.
09:02Z #1575 R3 fixes c81456e00 (local). R4 ui+code starts recorded; code a02e2950 first, FRESH ui-reviewer (agent-d25/r4-ui/brief.md) when code ends clean or a slot frees.
09:05Z #1575 R4 code ended 0 blocking 2 cosmetic (F13, F17 not fixed). R4 ui: fresh ui-reviewer spawning.
09:05Z #1575 R4 ui running: ae14264e396ef9278, 22 entries #3717-3738. Clean → implementer ad7d15d7 posts pr-body.md, pushes once, CI, merge.
09:52Z maestro: #1398 now 14:45-16:00Z; 12:00-13:30Z only PRs sharing no file with it: BOTH ours share one → before 12:00 or after. New order: #1582 first (CI green, clean), then #1575 (DIRTY: conflicts SettingGroup.native + SettingToggle.native with #1570; ad7d15d7 takes main in when a42e ends). Merged-tree check of #1582 in /home/user/wt/m1582 (throwaway, remove).
#1398 real head = chore/wip-feat-fut-8028-theme-contrast-r5b 4d1714c41 (614 files; list f1398). Shares 21 files with #1575 (8 conflicts), 7 with #1582 (3 conflicts); told maestro, who may ask to hold both. Popover/SectionNav/Input: start from #1398's result.
maestro 09:47Z: #1582 enters ~10:15Z (with #1572, #1581). #1575 merges only if reviewed+green before ~11:15Z, else after #1398 and WE resolve the 8 files. So ad7d15d7 takes main in and pushes by ~10:40Z.
maestro 09:48Z FINAL: #1582 ~10:15Z. #1575 AFTER #1398: no push/main merge now; finish R4 ui; bring main in once after #1398 (we resolve the conflicts). Next slot after #1582 merge: Popover (d19.md) on what r5b backup leaves. Hours: #1575 16:30-17:00Z, Popover ~18:00Z, SectionNav ~19:30Z.
09:58Z #1582 R1 ui ended 0 blocking, gate PASS, merged tree 48 files 1548 tests + types ok; merge waits for cd.yml (watch bss4in9v1), I run pr-merge myself. Popover D19 started: a4382e9a795850e72, wt FUT-8189, base 1004ad6bb. Agents now: a4382e9a + ae14264e (8626 R4 ui).
ON HOLD: #1575 (FUT-8626 + FUT-8885) waits on #1398's merge, maestro's order 09:48Z. GitHub label on-hold added (burn-down-plan 92, PROT-487). TAKE IT OFF when #1398 is in.
10:12Z #1582 MERGED ff45354c29. Watch npm (cd after main CI ~10:40, publish ~11:10).
quota 66% at 10:03Z (58% at 06:16Z)
10:2xZ #1575 R4 ui ended 0 blocking 1 cosmetic. Both rounds clean at c81456e00. After #1398: ad7d15d7 takes main in, posts pr-body.md, pushes once.
10:2xZ D28 started: aa56f8479445f8c50, /home/user/wt/FUT-8916, base 90683cc0a; A+B now, C after #1398. Running: a4382e9a (Popover), aa56f847. Watches idle+memory relaunched ~10:22Z.
D28: A (0dd789017) + B (c8cdbeeb6) done, local. RULING for C: the count is whole inside the bar at EVERY width; it moves in only where it would leave the bar, nothing changes where it fits. C starts when #1398 is in.
10:53Z maestro: #1575 also carries form's ready patch FUT-8937 item 2 (hint over an off UploadButton) + its test; name it in the PR. Too big -> send back. It needs round 5 (last). Order after #1398: #1579 (form), #1575, form's follow-ups.
10:58Z ad7d15d7 resumed: apply FUT-8937 item 2 on c81456e00 as its own local commit, with screens; round 5 after main is in. Tell session_01EF9cfJcpEyTc8w6RwAk1AU (form) at the merge.
11:04Z quota 68%. npm ui serves #1582 (gitHead 7e55142761ee6d1cd3ee914256ecc0afeb1d0f55)
11:03Z maestro: Input (FUT-1440 + FUT-8116) is OUT of this run (quota sum 92-94%). List ends with #1575, Popover, SectionNav. State of Input goes on its tickets + handoff. If quota > 80% by 18:00Z, SectionNav pauses too (keep committed + backup pushed). No extra rounds.
11:3xZ FUT-8626 head 2c9107534 (FUT-8937 item 2 in). ad7d15d7 resumed (18b): SettingToggle without state in HoverCard no longer opens = regression, fix; keyboard on rn-web = same as Button on main? prove.
11:2xZ a4382e9a: Popover ready for round 1, head 7b4fca6a25785b00d9c59b807e663fb3582bb45b
11:25Z R1 FUT-8189 starts recorded (ui+code); a899e618a9089076b = code reviewer running; ui reviewer when ad7d15d7 ends. Two P4 defects to note: Dialog no accessible name; web nonModal function anchor + disablePortal SSR.
11:3xZ FUT-8626 final local head before main: 3315c427ea5160b6a5880fdfc542ced825fe7192 (18b done; press-trigger part of form's patch reversed). Popover R1 ui reviewer spawned.
11:33Z FUT-8189 R1 code end recorded: 4 blocking F1-F4, a4382e9a fixes locally. RULING F4: raw RN Modal in an app = accepted as documented; library's hostless modals reset the context. When the PR opens: record R1 ends again with --pr.
11:50Z FUT-8189 R1 code fixes at 819253930a155339a3e9f039a57ff911dd07353d; harness once after the ui fixes, before round 2. Waits for R1 ui (a90505be).
12:20Z R1 ui F1 (blocking): hosted notice pinned after its anchor scrolls away; a4382e9a resumed on it. R1 ui itself: 32 entries left, est. 10-15 min.
- 12:38Z Popover R1 ui ended: 2 blocking (F1 anchor scrolled away, F3 notice over a later list), F2 same (note 48). Ruling: clamped notice may cover footer, documented. Siblings: MultiSelectMenu.native:268 own Backdrop, overlay papers = note 48. Both fixes with a4382e9a, then harness, round 2.
- note 49 added: MultiSelectMenu own Backdrop presses the parent (P4)
- 13:05Z maestro: #1398 -> ~16:45Z (second push ~15:00Z). Sent estimates: 1575 ~18:35, Popover ~20:30, SectionNav ~21:30; quota check 18:00Z stays
- 13:06Z maestro WAVES: w1 ~17:40Z #1579 then #1575; w2 ~18:35Z form follow-ups + Popover; w3 ~19:30Z SectionNav. Plan: at #1398 second push (~15:00Z) take its head + #1579 head locally in FUT-8626, resolve, round 5; push once after #1398 merges. Popover R2 / 8916 on that head too. Asked maestro for #1398 final sha, form for #1579 sha.
- 13:08Z form's #1579 CODE head = 47289ad4ab36405ee1f9a61672645837376e58b3 (reach via origin chore/wip-feat-fut-7809-total-form-native; use the sha, not the tip). Not final: form merges main in after #1398 (~16:45Z), pushes once (~16 files of conflicts, no new feature code), sends the new sha. It is an ancestor of the final, so taking it now then the final = small merge.
  Overlap (list scratchpad/f1579): FUT-8626 real conflict only Button.native (+ SettingGroup/SettingToggle from main); FUT-8189 conflicts Popover.native, DropdownMenu.native, PortalHost.native; FUT-8916 none of its own files.
  So: #1575 round 5 on #1398 final (~15:00Z) + 47289ad4a; Popover: take both in BEFORE its round 2 if ready by then, else round 2 now and the merge as conflict resolution.
- 13:31Z Popover R1 fixes done at 8e292a6ba (local); R2 ui+code started on it, base 7b4fca6a2
- 13:36Z MAESTRO ORDER CHANGED: #1398 -> ~19:15Z. We go BEFORE it. #1575: take main (19ebd8bd5) + form's #1579 pushed head, round 5, push once, merge right after #1579. Popover R2 on main, same window. WINDOW CLOSES 16:00Z; what is not ready goes after #1398. SectionNav after #1398, probably handoff, decided 18:00Z. "Do not cut a check." contrast told: web drawn differently = none. on-hold label off at the #1575 push. Popover code reviewer a899e618 PAUSED for the slot; ui reviewer a15afb running. Slots plan: implementer 8626 merge -> R5 ui (slot) -> R5 code when Popover ui ends -> Popover code.
- 13:36Z maestro: #1579 merges only after contrast's first push starts CI (~13:55Z, 14:25Z latest), #1575 right after. Popover: nothing in provider/PageTheme or tokens/ without telling contrast+maestro first. AT EACH MERGE send contrast (session_01EF9cfG8XqpimRNyjCMAV6B): PR number, web AND native components drawn differently, any new part that paints a ground or picks a text colour. 16:00Z hard close.
- 13:41Z MAESTRO, relaying the owner's order (typed in nav's chat 13:38Z, "2 finished fronts over 6 incomplete"): THIS FRONT FINISHES #1575 AND THEN PAUSES TODAY.
  (1) #1575 as planned, right after #1579, before 16:00Z. (2) Popover: running screens review ends its round; NO code review, no new agent, no fix after it; push branch + findings to the backup. (3) SectionNav, Input, FUT-7233's round: not started, stay saved. (4) after the merge: its report, metrics posted, notes 40-49 ruled, handoff (branch + sha each, done, findings left, order Popover -> SectionNav after #1398 -> Input, what #1398 changes for them), delete finished Task entries, nothing running, title with the pause sign, tell the maestro. Resumes after the quota reset or sooner.
  Notion writes were refused by auto mode before: do not go around it; handoff as a file + say so.
- 13:4xZ Popover R2 ui finding (worse, blocking, for the handoff, NOT fixed today): in a library modal the notice covers toasts of a ToastContainer written INSIDE that modal (ToastHost draws in place at z 1400; the notice is in the portal host layer above all children). Dialog 0/8->8/8, Drawer right 0/24->24/24, bottom 0/23->23/23. Root container unaffected. Shot agent-d19/r2-ui/mt.png
- 13:47Z #1579 pushed head 9765d9866 (main in); told ad7d15d7 to merge it; then R5 (last) of #1575
- 13:5xZ #1575 merged tree 626a9fcf3 (main + 9765d9866 + submit hold fix); R5 (last) started; Popover ui reviewer a15afb23 paused, resumes after
- 14:14Z #1579 MERGED, main 6a7a35ff27
- 14:2xZ R5 code #1575: 0 blocking, cosmetic F13 F17 F19; F18 (same, on main from #1579: SubmitButton under Tooltip) = note 50
- 14:30Z maestro: hard close now 19:00Z (#1398 ~23:45Z). Plan unchanged; no new work.
- 14:56Z Popover R2 ui end recorded: 1 blocking R2-ui-F1 (toast container inside a modal covered by an open notice), 0 cosmetic, 31 entries. NOT fixed (pause). Code 8e292a6ba + all reports in backup b4b6360c8 under .verify/handoff/. Metrics posted 14:56Z. Notes 40-50 ruling brief: ruling2/brief.md, slot 2.
- 15:0xZ notes 40-50 ruled (ruling2/report.md), rulings posted under each. Drafts ruling2/tickets: n1 (40+41), n2 (48), n3 (45), add-8189-n47 (47); reviewed by abde58fb, then file with P3 + bd: label, --reply 'Ticket: FUT-n'.
- 15:07Z filed FUT-8954 (n1), FUT-8955 (n2), FUT-8956 (n3), all P3 Backlog; note 47 -> FUT-8189 comment. Replies with Ticket: posted under 40,41,45,47,48. All 50 notes ruled.
- 15:2xZ R5 ui r5-ui-F1 (mouse hold on a live setting's row/title flips, same as main) RULED known limit, not blocking: FUT-8885 says 'on a phone', settings not in its list. Note 51 filed (needs a ruling). Author adds a sentence to NATIVE-NOTES before the push; pr-body gets the limit.
- 15:23Z main moved to 132a8859f (#1585 FUT-8934, #1586 FUT-8871 useWaits in Button). ad7d15d7 (head 591bede60 docs commit) takes main in: merge -s ours 6a7a35ff2 + merge origin/main, proves Button hold x useWaits, 400-line split, tests+gates. Then push on my go after R5 ui end.
- 15:28Z #1575 local head 8d2ae34b1 (main 132a8859f in), 1505 tests, gates 0; backup bd98d5955. Waits only for R5 ui end.
- 15:38Z #1575 R5 ui end recorded 0/0. Go given to ad7d15d7. SocialLoginButton loading w/o onClick losing its web Tab stop: accepted (no handler = not a real use), in known limits. Note 52 filed. 51,52 to be ruled by a58c0661.
- 15:39Z #1575 pushed 8d2ae34b1 (label off, body posted; I read the PR head and labels myself 15:40Z). re-read: burn-it-down-protocol (lines 1-88).
- notes 51 (IN SCOPE #1480) and 52 (PRE-EXISTING) ruled, replies posted. 51 -> ticket draft n4 to abde58fb. Not a blocker of #1575 (known limit, same as main).
- FUT-8961 created (P4, Backlog, note 51); reply with Ticket line posted. All notes 01-52 ruled.
- 15:44Z handoff drafted: handoff/HANDOFF.md ({{MERGE}} to fill). Popover R2 'notice cut by menu paper': documented limit on main (Popover/NATIVE-NOTES 7), no note.
- 16:05Z #1575 CI green+clean. review-gate by hand FAIL ui:r5:rounds-missing: ui R2, R3 started, never run (code blocked first). Nothing invented, no override. shared-packages has no Review Gate; pr-merge.mjs is its check (task-delivery-pr-merge.md 66-75), dry-run passes 16:08Z. Disclosed on FUT-8626. LESSON for the handoff: Popover, run BOTH kinds each round started. GO to merge given.
- 16:10Z #1575 MERGED 03323402e0. Next: npm, tickets, report, metrics, quota, handoff, pause.
- quota 78% (warning, 15:56Z). Metrics posted 16:10Z. contrast + form told. #1588 (rbac only) landed 1 min before ours, no shared file.
- E18 reconcile 16:12Z: label = 22 Merged, 4 In Progress (8189, 8886, 8887, 8916), 6 Backlog, 2 Todo (1440, 7241), 3 Duplicate.
- 16:15Z verdict comments posted on 8442 8446 8625 8626 8786 8954 8955 8956 8961 8189; a58c0661 rules 8190 8191 8134 8197 8218 8116; then burndown --final --post (maestro asked 16:11Z)
- 16:19Z six verdicts posted. Follow-ups by label 19: 5 CAUSED BY (8442 8446 8625 8626 8786), 14 IN SCOPE OF (gaps in what the run built), 0 old. Notes 52: 17 own, 35 old.
- 16:2xZ Notion handoff write REFUSED (auto mode classifier, 'Undermining Oversight'); one try, not repeated. Handoff = file .verify/handoff/HANDOFF.md on chore/wip-fix-FUT-8189-…
- 16:21Z maestro: Notion not retried; handoff path commented on FUT-8189. When npm serves + D25 report: stop ad7d15d7, last backup, title, last line with npm version.
- 17:00Z npm @12-apps/ui 6.222.2 gitHead 03323402e. D25 delivered. PAUSED.
- 17:58Z owner: go on. RESUMED. Order: Popover + Input in parallel (2 agents max), SectionNav after #1398 (open, dirty).
- 18:10Z Input moved to bd:ui-native-dataviews-10 (17:18Z). Running: D19 Popover resumed, D30 FUT-8954 (AlertDialog focus). Both PRs after #1398 (main closes 19:00Z). FUT-8961 next free slot; 8955 after Popover.
- 18:06Z maestro: Popover green then merges right after #1398 (~02:15-02:45Z 25/12); D30 = 8954+8956+8961 one PR; 8955 after Popover. Maestro judges quota 19:30Z.
- 18:05Z agreed with maestro: Popover round 3 held until #1398's final head (~23:30-00:00Z) is taken in; small PR reviewed now only if it shares no file with #1398.
- 18:07Z owner to the maestro: stop what is not near its end. PAUSED AGAIN. Popover 598436e58 (wip, red tests only), FUT-8954 no code.
