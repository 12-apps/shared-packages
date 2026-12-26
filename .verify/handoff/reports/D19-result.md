# FUT-8189 + FUT-8190: ready for round 3

Local head: 4335810a6f42f5645198dd32b0079899aabc31fe, base main e0165302b (merged in a29920850). Not pushed, no PR.

## R2-ui-F1, blocking, class `layout`: a hosted notice covered the toasts written in the same modal
Web, measured before building on a production Storybook, Dialog, Drawer (bottom, right) and Sheet at 390 and 1280: the toasts are always `position: fixed`, z 9999, under BODY, at the edge of the WINDOW (1280: Toast [1095,0,1280,80], Sonner [908,16,1264,88]; Dialog paper [240,318,1040,482]). So native toasts moved there too.
Fix: a toast host in a library modal draws itself through the modal's own portal host. Order in that host: notice -2, toasts -1, everything else 0 (`HOSTED_LEVEL`, portal-store.native.ts).

| neighbour or state | closed by |
|---|---|
| ToastContainer and SonnerProvider over an open notice, every modal | Popover.layers.native.test.tsx (the 10 red cases, unedited, green) |
| lists, menus, tooltips and caller portals still over a notice | Popover.layers.native.test.tsx |
| drawn once, whole window, in Dialog, Sheet, Drawer | ToastHost.modal: "are drawn once, by the portal host of %s, over the whole of it" |
| action; close button | ToastHost.modal: "answer their action", "close by their button" |
| the raiser unmounts, the modal stays | ToastHost.modal: "go with what raised them, and leave the modal open" |
| an app's own PortalHost, also inside a modal: unchanged | ToastHost.modal: "are drawn in their place in a PortalHost of the app, in a modal or not" |
| keyboard up, toasts | ToastHost.modal: "rise over the keyboard from there" |
| keyboard up, hosted notice | Popover.keyboard: "moves a notice hosted by a modal to end above the keyboard" (new); Popover.scrolled: "goes when the keyboard takes the room its anchor was in, and comes back with that room" |
| Android elevation 0 hosted, 24 elsewhere | ToastHost.modal |
| outside a modal: zIndex 9999, elevation 24, in place | ToastHost.native.test.tsx, unedited |

Mutants, 5 of 5 caught by ToastHost.modal and Popover.layers: toasts under the notice (10 failed), toasts over lists (6), elevation 24 (1), never hosted (16), always hosted (2).

Browser drive (r2-ui harness, production native build, only the toasts' own boxes counted, notice at opacity 1): 0 toast points hidden in all 8 modals (dialog, drawer bottom and right, sheet, side sheet, usable, stacked, alert), notice opened before or after the toasts, each kind with a real overlap in at least one run at 390 (sampled points per run: 3 to 24); at 1280 the side drawer (15) and side sheet (3) overlap, the others do not reach the toasts. No real keyboard, device or Android was driven.

## Note 47, class `logic`: server render with `disablePortal` and a function `anchorEl`
Popover.notice.tsx holds no function anchor on a server. Closed by popover-notice-server.test.tsx, "writes the notice in its place without asking such a function, kept mounted: %s": 2 failed on the old code, green now.

## Consequences to know
- In a library modal, toasts now sit at the edge of the window, not of the modal's content (as on the web).
- An element passed as a toast's message there gets the ui theme only, not other contexts of the caller.
- In an app's raw RN Modal opened inside a library modal, toasts go to the library modal's host, underneath it.
- Native lists stay over the toasts; on the web the toasts are over the lists.

## Checks
- Native tests, by file: 95 files, 3548 passed, plus 47 that reach the diff through others, 1370 passed. After them only two test files changed, rerun whole: ToastHost.modal 16, Popover.keyboard 11.
- Web Popover `__tests__`: 4 files, 69 passed.
- Types of packages/ui: exit 0. Gates: gates.txt. Red in this worktree only: knip and complexity, every finding in the untracked `.verify/`. The whole-repo flakiness lane passed my time limit; its config on the diff's files gave errors in my new test only, fixed, 0 now. ui-stories (whole Storybook) and wiring not run.
- Stories on production builds, 5 windows each: native Popover, Toast, Sonner 140 of 140 plays; web Popover 160 of 160.
- New story ToastsOverANotice: shots at 320, 390, 1280, 1920, light and dark, in .verify/after/toasts-over-a-notice; no sideways scroll; 320, 390 and 1280 opened.
- Not rerun on this head: harness overlays.spec.ts.

---
# Earlier, round 1 (code and screens) fixed

Local head: 8e292a6ba5b0f927094f628d55d0ba851bd8ac6c (branch fix/FUT-8189-popover-notice-and-backdrop, base 1004ad6bb, 14 commits, nothing pushed, no PR).
Self-check: 15 of 16. Open: checklist shared-package line 12, no future-pay ticket is named for raising the @12-apps/ui pin.

On this head:
- Native tests: 15 touched files, 228 passed. Counts per file in tests.txt, red runs in tests-red-base.txt.
- Types of packages/ui, exit 0. Gates: 17, all exit 0 (gates.txt).
- Harness, library reinstalled from this head: typecheck and bundle exit 0, overlays.spec.ts run once, 33 passed (harness.log).
- Mutants of this round: 16 of 16 caught (mutants.txt), run before the last commit, which only moved the z-index choice into a function.
- Production Storybook, built before that same commit: 50 of 50 plays without an error at 390x600, 390x800, 1280x700, 1280x900, 1920x1080 (ui-plays2.log).

Not run again (last run on an earlier head):
- Web Popover, 4 files, 67 passed on 819253930: no web code changed since.
- The 54 native files the change reaches, 1075 passed, in the code round.
- On 7b4fca6a2: types of the packages that consume the library; `quality:wiring` (red in this worktree, names payments-e2e, clean in a fresh checkout); main 922e70681 merged clean; #1398 at f9216d548 conflicted in Button.native.tsx only, a file this branch does not touch.
- `quality:ui-stories` was never run to its end: it needs the results of the whole Storybook run, which CI makes.

## Fixes of round 1
Paths are under packages/ui/src.
- r1 ui F1, fixed (32a2ef144): components/data-display/Popover/Popover.scrolled.native.test.tsx, "goes with its anchor under the title and the foot of %s, and comes back with it" and the cases after it. 16 of 17 red on 819253930; the 17th, "stays in the window beside an anchor that is past it, as before", holds what must not change. Rule: a hosted notice is seen only while some of its anchor is inside every scroller around it and the window. Storybook, 300 wheel steps up and down in a Dialog and in a UsableModal at 390x600 and 1280x700: 0 steps where the notice and its anchor disagree (ui-scroll2.log).
- r1 ui F3, fixed (d284481a9): components/data-display/Popover/Popover.layers.native.test.tsx, "draws %s over a notice that was open" and "keeps %s over a notice that opens after it", 8 layers each. 10 of 21 red with the Popover of 819253930. Cause as the reviewer read it: zIndex.tooltip inside the portal host, where the lists have none. Rule: in a modal's portal host the notice is under everything else the host draws, and still over the modal's content. The story `ListOverANotice` fails at all five sizes with the old z-index.
- r1 code F1, fixed: components/data-display/Popover/__tests__/popover-non-modal.test.tsx, "Popover nonModal > held to an anchor > is drawn in the body, or in the container given, when the anchor is a function whose ref was never set". Red on 7b4fca6a2. The server case in popover-notice-server.test.tsx, "renders with an anchor that is not an element: a function whose ref was never set", was green there too.
- r1 code F2, fixed: same non-modal file, "that one function finds only later, in a frame > is drawn in the document of its anchor when it opens, kept mounted" and "> ... at the next render, open from the start". Both red on 7b4fca6a2. "stays there while the function gives nothing again" was green there; it is held by a mutant. The notice asks again after each render while open, never on scroll.
- r1 code F3, test added, code unchanged: platform/anchored-layer.native.test.tsx, "presses the trigger under it with a mouse that follows a finger, and not from outside it". Green on 7b4fca6a2, red with locationX/locationY in place of `at`.
- r1 code F4, fixed: platform/hostless-modal.native.test.tsx, "draws a notice written in %s inside it, not in the Dialog under it", 6 cases: DropdownMenu as a row, DropdownMenu as an icon, ContextMenu, PickerSheet, Lightbox, MapPreview on the whole window. All red on 7b4fca6a2. PickerSheet, Lightbox and MapPreview take no caller node, so a mocked part draws the notice in those three. An app's raw React Native Modal: NATIVE-NOTES.md says it is by decision, and names PortalHost.
- r1 code F5, left by the orchestrator's ruling: same on main.
- r1 code F6, corrected: acceptance.md row 1, 10 modals.

## Layers over a notice (r1 ui F3)
Points of the open layer that the notice covers / points where the two overlap, first with the notice opened before the layer, then after it. Every row now covers as many points as the base. 0/0 means the two do not overlap there, so that row proves nothing in the browser: the caller's Portal in a modal, the Tooltip in a UsableModal (one point at most), and the ContextMenu at 1280. The unit test covers all three in a Dialog. Shots in f3-shots/.

| width | in | layer | base, notice first / last | 819253930 | now |
|---|---|---|---|---|---|
| 390 | dialog | Autocomplete | 0/16 / 0/16 | 16/16 / 16/16 | 0/16 / 0/16 |
| 390 | dialog | CreatableSelect | 0/24 / 0/24 | 24/24 / 24/24 | 0/24 / 0/24 |
| 390 | dialog | Select | 0/12 / 0/12 | 0/12 / 0/12 | 0/12 / 0/12 |
| 390 | dialog | DropdownMenu | 0/21 / 0/21 | 0/21 / 0/21 | 0/21 / 0/21 |
| 390 | dialog | ContextMenu | 0/12 / 0/12 | 0/12 / 0/12 | 0/12 / 0/12 |
| 390 | dialog | nested Popover | 0/36 / 0/36 | 0/36 / 0/36 | 0/36 / 0/36 |
| 390 | dialog | Tooltip | 0/4 / 0/4 | 0/4 / 4/4 | 0/4 / 0/4 |
| 390 | dialog | caller's Portal | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 390 | usable | Autocomplete | 0/16 / 0/16 | 16/16 / 16/16 | 0/16 / 0/16 |
| 390 | usable | CreatableSelect | 0/24 / 0/24 | 24/24 / 24/24 | 0/24 / 0/24 |
| 390 | usable | Select | 0/12 / 0/12 | 0/12 / 0/12 | 0/12 / 0/12 |
| 390 | usable | DropdownMenu | 0/21 / 0/21 | 0/21 / 0/21 | 0/21 / 0/21 |
| 390 | usable | ContextMenu | 0/12 / 0/12 | 0/12 / 0/12 | 0/12 / 0/12 |
| 390 | usable | nested Popover | 0/36 / 0/36 | 0/36 / 0/36 | 0/36 / 0/36 |
| 390 | usable | Tooltip | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 390 | usable | caller's Portal | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 390 | none | Autocomplete | 16/16 / 0/0 | 16/16 / 0/0 | 16/16 / 0/0 |
| 390 | none | CreatableSelect | 24/24 / 0/0 | 24/24 / 0/0 | 24/24 / 0/0 |
| 390 | none | Select | 0/12 / 0/12 | 0/12 / 0/12 | 0/12 / 0/12 |
| 390 | none | DropdownMenu | 0/21 / 0/21 | 0/21 / 0/21 | 0/21 / 0/21 |
| 390 | none | ContextMenu | 0/12 / 0/12 | 0/12 / 0/12 | 0/12 / 0/12 |
| 390 | none | nested Popover | 0/36 / 0/36 | 0/36 / 0/36 | 0/36 / 0/36 |
| 390 | none | Tooltip | 4/4 / 4/4 | 4/4 / 4/4 | 4/4 / 4/4 |
| 390 | none | caller's Portal | 6/6 / 6/6 | 6/6 / 6/6 | 6/6 / 6/6 |
| 1280 | dialog | Autocomplete | 0/8 / 0/8 | 8/8 / 8/8 | 0/8 / 0/8 |
| 1280 | dialog | CreatableSelect | 0/24 / 0/24 | 24/24 / 24/24 | 0/24 / 0/24 |
| 1280 | dialog | Select | 0/6 / 0/6 | 0/6 / 0/6 | 0/6 / 0/6 |
| 1280 | dialog | DropdownMenu | 0/21 / 0/21 | 0/21 / 0/21 | 0/21 / 0/21 |
| 1280 | dialog | ContextMenu | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 1280 | dialog | nested Popover | 0/36 / 0/36 | 0/36 / 0/36 | 0/36 / 0/36 |
| 1280 | dialog | Tooltip | 0/4 / 0/4 | 0/4 / 4/4 | 0/4 / 0/4 |
| 1280 | dialog | caller's Portal | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 1280 | usable | Autocomplete | 0/8 / 0/8 | 8/8 / 8/8 | 0/8 / 0/8 |
| 1280 | usable | CreatableSelect | 0/24 / 0/24 | 24/24 / 24/24 | 0/24 / 0/24 |
| 1280 | usable | Select | 0/6 / 0/6 | 0/6 / 0/6 | 0/6 / 0/6 |
| 1280 | usable | DropdownMenu | 0/21 / 0/21 | 0/21 / 0/21 | 0/21 / 0/21 |
| 1280 | usable | ContextMenu | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 1280 | usable | nested Popover | 0/36 / 0/36 | 0/36 / 0/36 | 0/36 / 0/36 |
| 1280 | usable | Tooltip | 0/0 / 0/0 | 0/0 / 0/1 | 0/0 / 0/1 |
| 1280 | usable | caller's Portal | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 1280 | none | Autocomplete | 8/8 / 0/0 | 8/8 / 0/0 | 8/8 / 0/0 |
| 1280 | none | CreatableSelect | 24/24 / 0/0 | 24/24 / 0/0 | 24/24 / 0/0 |
| 1280 | none | Select | 0/6 / 0/6 | 0/6 / 0/6 | 0/6 / 0/6 |
| 1280 | none | DropdownMenu | 0/21 / 0/21 | 0/21 / 0/21 | 0/21 / 0/21 |
| 1280 | none | ContextMenu | 0/0 / 0/0 | 0/0 / 0/0 | 0/0 / 0/0 |
| 1280 | none | nested Popover | 0/36 / 0/36 | 0/36 / 0/36 | 0/36 / 0/36 |
| 1280 | none | Tooltip | 4/4 / 4/4 | 4/4 / 4/4 | 4/4 / 4/4 |
| 1280 | none | caller's Portal | 6/6 / 6/6 | 6/6 / 6/6 | 6/6 / 6/6 |

## Differences from the tickets
- The tests asked for in Popover.wires.native.test.tsx are in the new Popover.modals.native.test.tsx.
- The disablePortal suspicion of area note 22 was measured and does not hold: same place before and after a resize. No code change.
- FUT-8190 is still in Backlog on Linear.

## Known limits
- An app's raw React Native Modal opened from inside a library modal still draws the notice underneath, unless a PortalHost is mounted in it. By decision, in the notes.
- With its anchor in view, a notice clamped to the window can cover the modal's footer ("Salvar") and its own button. Presses pass through. Accepted by ruling.
- Hiding a notice with its anchor needs React Native 0.82. Before that the notice stays at the window's edge, as at 819253930.
- The evidence is on react-native-web, in a browser and in jsdom. Nothing ran on a real device.

## Defects found
- P4, sub:ui: the native Dialog gives its dialog role no accessible name, from its title or from a DialogHeader; only a caller's aria-label names it. Dialog.md promises aria-labelledby. Evidence on main 1004ad6bb: packages/ui/src/components/feedback/Dialog/Dialog.native.tsx passes only the caller's props to ModalLayer; seen in the harness, where the role had no name for a dialog titled "Editar item".
