# FUT-8189 + FUT-8190, round 2, ui

Head 8e292a6ba5b0f927094f628d55d0ba851bd8ac6c, base 1004ad6bb16f2c0aa998b72e1f8bc5ebc68d2565.

**Verdict: 1 blocking finding, R2-ui-F1.** Round 1 F1 and F3 are closed; the toast is a layer F3 did not name. All drives are on react-native-web: no device, Android Back, screen reader, real keyboard or old/new architecture was tested. Web stories were skipped: no web drawing changed.

## Checklist

**Shared package**
- 1 commit types: ok, the 14 commits read are `fix`, `test`, `docs`, `refactor`; the refactors only move code of the same change, the visible work is in `fix`.
- 2 breaking: ok, no breaking API seen, no `!` or footer.
- 3 `RELEASE-MAJOR`: not applicable, absent.
- 4 new package: not applicable, none.
- 5 host-agnostic: ok, no host name, brand or colour literal added in `packages/ui/src`; the author's `gates.txt` shows 17 gates at exit 0 (not re-run by me).
- 6 tarball: ok, no new import path; the harness has its page and cases (`PopoverInside.tsx`, `overlays.spec.ts`).
- 7 ui change: ok, `native-parity.mjs --check` run by me is clean, stories and native tests exist. `harness/native` passed 33 in the author's run, not run by me.
- 8 errors reported: not applicable, the diff catches no unexpected error.
- 9 manifest: not applicable, a plain library.
- 10 one implementation: ok, the shared `Backdrop` and one `HostlessModal`.
- 11 tests: author's `test:changed` selection 54 files, 1075 tests; run by me, 10 files, 139 tests (#3899).
- 12 consumer: no pin ticket exists; ruled not a finding (Renovate raises it).

**Frontend: the guidelines**
- Tokens: ok, no hex or rgba added.
- Container queries, remote assets: not applicable, neither is used.
- Every state drawn: loading, empty, error, disabled not applicable to a notice; focus never lands on it (mat).
- Error sentence: not applicable, no error state.
- U1 to U7: ok in the eight stories, closed and open, judged by eye and by `mat.mjs` numbers, not by `viewport-screenshots.mjs`; the exception is R2-ui-F1.

**Frontend: before anything**
- Main's screens captured: ok, my own base build, same drives.
- Every place the control appears: ok, the eight stories, the other Popover stories, 9 modals, and the overlays that use the shared code (#3891 to #3895).
- Sibling search: the code reviewer's; toast found on screen.
- Added components are the library's: ok (#3898).
- Only `@12-apps/ui` in screens: ok by reading (#3898); `multi-device.mjs` belongs to future-pay, not applicable here.

**Frontend: what a person does**
- Keyboard: Escape closes a list over a notice and leaves the Dialog; the notice takes no focus. The rest by the author's unedited tests.
- Scroll: ok, showing or hiding a notice moves no scroller.
- Layout jump: ok, the notice takes no room; 8 px from its anchor.
- Progress; form keeps typed text: not applicable, neither exists.
- Input devices: mouse, wheel and touch driven by me; pen, hold and two fingers were round 1's drives.
- Focus on a remote state: not applicable to the drawing; opening a notice from code moves no focus.

**Frontend: cases a fix was not tried with**
- Small and large: ok, tall content, short notice, 40 rows, near each edge.
- Widths and themes: ok, 320, 390, 1280, 1920, both themes for the eight stories; one of each for the others, as asked.
- Touch targets 40 px: the notice is no target; no button size changed.
- Contrast and dark raised surface: ok, notice text from shot pixels 15.6:1 dark, 11.0:1 light (`notice` story; the same paper is used in a modal). Axe Q1 was not run.
- Retry after a gone choice; network failure; temporary message; terminal message; state cleared on a phase: not applicable, none in this diff.
- Store brand, night: dark ok; nested theme driven in a Dialog; no store brand in the library.

**Frontend: copy and audience**
- Reused copy, staff controls, staff or debug strings: not applicable, only story text was added.

**Frontend: fields hidden for a sole option**
- Not applicable, no field.

**Frontend: what the change took away**
- Everything still done: no, toasts written inside a modal are no longer readable under an open notice: R2-ui-F1.
- Refusal non-final; refusal final; reader of an older API: not applicable, none.

**Frontend: e2e**
- Assertion loosened: ok, `overlays.spec.ts` only gains cases.
- Run on the real harness: ok by the author's run, 33 passed; not run by me.
- Route globs: not applicable, no route.

**Frontend: reuse**
- Reused, not rebuilt: ok, shared `Backdrop` and the existing portal store.
- Fixed in the reused component: ok, in Popover and Portal, no story patched.
- Concept re-implemented: ok, none seen on the ui side.

**Common**
- 1 missing test: no test draws a toast over a notice in a modal; `LAYERS` in `Popover.layers.native.test.tsx` omits Toast. Part of R2-ui-F1.
- 2 each wiring has a red test: author's mutants 16 of 16 caught, run before the last commit, which only moved the z-index choice into a function; I ran no mutant.
- 3 hygiene: none raised.
- 4 production ready: not yet, R2-ui-F1. Beyond it nothing was seen missing here; devices and screen readers are unproved. Rollback is the previous package version.

## Findings

### R2-ui-F1 — in a library modal an open notice covers the toasts of a ToastContainer written in that modal
vs main: worse
blocking: yes

- Reproduced with the probe story (`rev-scratch--modals`, `layer:toast;beside:!true`), the container beside the modal's scrolled content, three toasts, the notice opened before them and after them (same numbers both ways). Points of the toasts hidden under the notice / points where the two overlap:

| width | in | base | head |
|---|---|---|---|
| 390 | Dialog | 0/8 | 8/8 |
| 390 | Drawer right | 0/24 | 24/24 |
| 390 | Drawer bottom | 0/23 | 23/23 |
| 1280 | Drawer right | 2/24 | 24/24 |
| 1280 | Dialog, Drawer bottom | 2/2 | 2/2 |
| 390 | a screen, no modal | 0/18 | 0/18 |
| 1280 | a screen, no modal | 1/1 | 1/1 |

- With the container inside the scrolled content of a Dialog, 390, light and dark: base 1/24, head 24/24.
- Shot, base then head, Dialog then Drawer right: /tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/mt.png
- Expected: the toasts over the notice, as on main. The brief names Toast among the layers over a notice, and `Popover/NATIVE-NOTES.md` line 9 says that in a modal "whatever else is open is drawn over the notice".
- Cause, by reading: `ToastHost` is drawn in place, zIndex 1400; the notice is now in the modal's portal host, a layer over all the modal's children, so its own -1 (`levelOf`, `Popover.native.tsx:127`) orders it only inside that host.
- Reproduce: make worktrees of the head and the base at `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/checkout` and `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/base` and ; run `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/build.sh checkout base` (it takes heavy.sh itself, copies `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/scratch/` to `packages/ui/out/`, probe story `out/r2/Rev.stories.tsx`, and builds the native Storybook to `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/sb/`); serve the two builds on 7471 and 7472. Open `iframe.html?id=rev-scratch--modals&args=kind:dialog;layer:toast;beside:!true` at 390x800, call `__notice(true)` in the page to open the notice, then show three toasts with the story's own trigger. `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/layers.mjs` with `lib.mjs` does and counts all of it.
- No test covers it: `LAYERS` in `Popover.layers.native.test.tsx` has no Toast.
- Limit: a container in the app's root view, the documented place, is not affected: no toast was seen over an open Dialog in either build. Only an app that writes the container inside the modal sees this.

## Closed

- F1 — test: packages/ui/src/components/data-display/Popover/Popover.scrolled.native.test.tsx :: goes with its anchor under the title and the foot of %s, and comes back with it
- F3 — test: packages/ui/src/components/data-display/Popover/Popover.layers.native.test.tsx :: draws %s over a notice that was open

## Proof of the closed items

**#3875 checkout, builds, head.** Own worktrees `r2-ui/checkout` (HEAD 8e292a6ba5b0f927094f628d55d0ba851bd8ac6c) and `r2-ui/base` (HEAD 1004ad6bb16f2c0aa998b72e1f8bc5ebc68d2565), `git status --porcelain` empty in both; , dependency build and the native Storybook build exit 0 in both; served on 7471 (head) and 7472 (base) by my own static server.

**#3876 r1 F1 and #3886 the notice while its modal scrolls.** `scroll.mjs`, output `scroll.out` (Dialog in the drive's first run), 390x700 and 1280x800, Dialog, Drawer bottom and right, Sheet bottom and side, UsableModal (sheet and drawer), StackedModal, AlertDialog, Popover with a scrolling paper. An in-page logger reads each frame: notice opacity against the part of the anchor the scrollers leave in view. In all 9 modals at both widths the notice is hidden when the anchor is out and drawn when it returns; shots `shots/scroll-*-{open,away}.png` opened.

**#3887 no flicker.** Same drives: wheel 20 px steps down and back, one 3000 px wheel each way, a real touch drag that stops midway and goes on, three flings. The longest run of frames in disagreement is 1 (the frame of lag) and the opacity changes once per crossing, never while the anchor stays in view. At rest the notice is 8 px from its anchor (0.0 px off) wherever the window does not clamp it.

**#3890 and #3877 r1 F3, layers over a notice.** `layers.mjs`, base and head, the notice opened before the layer and after it, 8 layers (Autocomplete, CreatableSelect, Select, DropdownMenu, ContextMenu, Popover, a caller's Portal, Tooltip): 390x800 light in Dialog, UsableModal, Sheet bottom and side, StackedModal, Drawer right and bottom, AlertDialog, Popover (`lay390.rows`, `lay2.out`); 1280x800 dark in Dialog, UsableModal, Sheet side, Drawer right and outside a modal (`lay3.out`); a nested theme in a Dialog at 320 and 1920 (`lay4.out`). In every modal row the head hides 0 points of the layer. Shots opened: contact sheets `ly-390-*.png`, `lyA.png`, `ly-1280-dialog.png`, `ly-1280-usable.png`, `lyB.png`. Outside a modal the numbers equal the base's: there a notice still covers a caller's Portal (44/44), a Tooltip (4/4) and, opened first, the lists of Autocomplete (18/18) and CreatableSelect (42/42), as on main. Rows with no overlap prove nothing: at 390 Sheet bottom with CreatableSelect, DropdownMenu, Portal, Tooltip; at 1280 ContextMenu in Dialog, UsableModal and outside, Portal in UsableModal, Drawer and Sheet side, Tooltip in UsableModal. The toast is the one layer that is not over the notice: R2-ui-F1. On its own story (ListOverANotice) F3 is closed at 4 widths in both themes.

**#3878 to #3885 the eight stories, full matrix.** `mat.mjs` (output `mat.out`, 64 rows) and `closed.mjs` (`closed.out`, 48 rows): 320, 390, 1280, 1920, light and dark, closed and open. 144 shots in `mat/`, opened as the contact sheets `mm-<width>-<theme>.png`. No console error, no sideways scroll in any row.
- NoticeInDialog, NoticeInUsableModal (1280, 1920), NoticeInStackedModal, both scrolled stories: the notice is whole, inside the window, not cut by any box, 8 px under its button. In StackedModal below 500 px it starts 16 px from the window's edge while its button starts at 0: the edge gap.
- NoticeInSheet at every width and NoticeInUsableModal at 320 and 390: whole and in the window, but pushed up over its own button and "Salvar" (ruling b, not a finding).
- Both scrolled stories: opacity 0 with the button scrolled away, title and footer clear.
- In the modal stories the notice is not touched (a point on it hits what is under it), takes no focus, and sits under `aria-hidden`.
- ListOverANotice: 6 options, 4 of them over the notice, 0 covered; Escape closes the list and leaves the Dialog and the notice.
- InsideAPressedCard: a click on the paper keeps it open and the card at 0 presses; a click on the backdrop closes it, card still 0; a click on the card then gives 1.

**#3888 anchors in nested scrollers, partly visible, zoomed, animated.** `anchors.mjs` part A, `anchors.out`, 390x800 light and 1280x800 dark, in Dialog, UsableModal, Sheet side, Drawer right and StackedModal; shots `shots/anc-*.png` opened as `anc390a.png`, `anc390b.png`, `anc1280a.png`, `anc1280b.png`. A vertical and a horizontal scroller inside the modal's own: with 5 px of the anchor left the notice is whole and drawn, with none left it is hidden, and it returns with the anchor (all 20 rows). Under a scaled parent (transform and CSS zoom) the head puts the notice where the base does, 8 px under the drawn button (all 20 pairs). With an anchor moved sideways without a stop, in 120 frames the notice was hidden in none and at most 0.5 px from where the anchor was in this frame or the last. In StackedModal at 390 the number is 15.9 px only because the notice keeps 16 px from the window's left edge while the button goes to 0.

**#3889 open at mount, and keepMounted.** Same script, part B, light, 390 and 1280, in Dialog, UsableModal, Sheet bottom and side, Drawer right, StackedModal and outside a modal; every frame logged from page load; shots `shots/mnt-*.png` opened as `mnt390.png`, `mnt1280.png`. Open at mount with the anchor 40 rows down: one frame has opacity 1, about 100,000 px off the window (the place before it is measured), then it is hidden; nothing is ever seen in the window. Scrolled to, it is drawn 8 px under its button. Kept mounted: never seen while closed, not seen when opened out of view, seen when scrolled to, gone when closed.

**#3898 stories.** `Popover.modals.native.stories.tsx`, read whole: Dialog, StackedModal, UsableModal, Sheet, Autocomplete, Button, Box, Card, Text and Popover, all of the library, with neutral props; from react-native only the `View` type. No `sx`, `style`, `className`, raw MUI or react-native primitive (`paperStyle={{ marginTop: 8 }}` is Popover's own prop). `harness/native/src/PopoverInside.tsx` holds a raw `Pressable`: it is the harness, not a screen or a story, and row 14 of the acceptance asks for it.

**#3891 modals that host no portal.** `hostless.mjs`, `hostless.out`: a notice written in the caller's node of DropdownMenu and ContextMenu, 390 light and 1280 dark, 24 pairs, head equal to base in every number; shots `hl390.png`, `hl1280.png`. The notice stays with its menu and does not go to the Dialog under it, but the menu cuts it in both builds (see Defects found). PickerSheet, Lightbox and MapPreview take no caller node in these stories: only `hostless-modal.native.test.tsx` covers them.

**#3892 Popover stories outside a modal.** `cmp.mjs`, `popopen.mjs`, `popopen2.mjs` against the base, 4 widths and both themes. Opened by click: near-each-edge (4 buttons), tall-content and notice, 48 pairs, same boxes and 0 px different; `cs-open.png` and `cs-notice.png` opened. `popopen.out`'s notice rows opened nothing (the story opens on the second click); `popopen2.out` replaces them. Open at mount outside a modal: same box on both.

**#3893, #3894, #3895 other overlay stories against the base.** `cmp.out`, 156 rows including #3892's closed ones, one rotated width and theme per story: Sheet 7, Modal 1, Tooltip 3, InteractiveTooltip 5, HoverCard 5, Toast 5, Portal 1, ContentToolbar 4 (the multi-select menu), DropdownMenu 2, Lightbox 5, AddressAutocomplete 16. Same boxes in all; 149 rows differ by 0 px. In the other 7 the difference is render noise: the same build against itself differs by the same order (`noise.mjs`, 0 to 41 px). All ten `cs-*` sheets of these stories opened: nothing newly cut or broken.

**#3896, #3897 acceptance.** S = seen by me, A = author's evidence read.
- 1 ok, S: whole and in the window in Dialog and UsableModal; at 320 and 390 the UsableModal notice is pushed over its button (ruling b).
- 2 ok, S: takes no touch, no focus, under `aria-hidden`.
- 3 ok, S: #3892.
- 4 ok, A: both notes changed, `NATIVE.md` regenerated with no change. Popover's note line 9 is false for a toast (R2-ui-F1).
- 5 and 13 ok, S for the diff: test edits only add cases; `anchored-layer.native.test.tsx` gives its helper a parameter and adds a case.
- 6 and 14 ok: the cases are in `Popover.modals.native.test.tsx`, not the file the ticket names, plus the harness cases.
- 7 ok: server render and warning tests green in my run; the case at `Popover.native.test.tsx:296` green in the author's.
- 8 and 9 ok, S for backdrop and paper (InsideAPressedCard); the button in the paper by test.
- 10 ok, A: unedited cases green in the author's run; Escape over a list, S.
- 11 ok, S by reading: the shared `Backdrop` is imported.
- 12 ok, S: "clean — 163/193 subpaths, 3274 shared stories run natively".
- 15 ok: `backdrop.press.native.test.tsx` green in my run; harness case by the author's run.

**#3899 touched tests, whole files, at this head.** Native config, 8 files, 90 passed: modals 24, layers 21, scrolled 17, anchored-layer 5, box-in-view 12, hostless-modal 6, backdrop.press 4, warning 1. Web config, 2 files, 49 passed. Exit 0 both (`tests-native.out`, `tests-web.out`).

**#3904 what the self-check got wrong.** `result.md` calls F3 done on 8 layers, but Toast, a layer the brief names, was not among them; `NATIVE-NOTES.md` line 9 then promises that whatever else is open is over the notice, which is false for a toast in a modal. Its open line 12 (no pin ticket) is honest and ruled. Its table marks rows with no overlap as proving nothing, which is right.

## Defects found

Same on main, nothing filed by me:
- A notice written in a menu item is cut by the menu's paper: seen 0 of 154 px (DropdownMenu, item node), 4 of 154 (DropdownMenu, icon), 1 of 154 (ContextMenu, icon). 390 light, in a Dialog and on a plain screen, base and head equal. Cause: the menu's scroller and `overflow: hidden`, `packages/ui/src/components/navigation/DropdownMenu/MenuPaper.native.tsx:186`.
- Outside a modal a notice covers a Tooltip, a caller's Portal, and an Autocomplete or CreatableSelect list opened after it; points in #3890.

## Cleanup

Both servers stopped by PID (20566, 20568); worktrees `r2-ui/checkout` and `r2-ui/base` and the builds `r2-ui/sb` removed; report, scripts, probe story and shots kept in `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/`; nothing else touched.
