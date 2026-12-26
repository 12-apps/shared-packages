# PAUSED, not ready for round 3 (resume brief)

Local head: 598436e5846a408083b5a8f771e01ac18ce19ccf (wip, RED on purpose), over the merge e6f7f8927. Not pushed, no PR.

## Done
- 1. origin/main 1498aac9f merged: e6f7f8927 (parents 8e292a6ba and 1498aac9f). Conflicts resolved in Popover, DropdownMenu and PortalHost (.native.tsx), both sides kept. Before the commit, on that tree: 11 native files, 201 tests passed (rs-merge.log); check-types exit 0 (rs-merge-types.log).
  The hook take-main-in-with-pnpm-restack was passed with its own documented override: no restack command here, no squash-merged parent.
- 2, first half only: red tests for R2-ui-F1 in Popover.layers.native.test.tsx: 10 failed, 25 passed (rs-f1-red.log). ToastContainer and SonnerProvider added to LAYERS; Drawer right and bottom, StackedModal and AlertDialog added to MODALS.

## Not done
- 2, the fix (no product code written), and the browser drive. No after number exists for R2-ui-F1.
- 3 note 47, 4 notes, 5 neighbours list, 6 tests/types/gates/stories, 7 trial merge with pr/1398: not started.
- Not run on the merged tree: PickerSheet, ContextMenu, Lightbox, MapPreview, Tooltip, anchored-layer, backdrop, web Popover tests, any gate.

## Exact next step: the fix of R2-ui-F1
1. utility/Portal/portal-store.native.ts: export HOSTED_LEVEL = { notice: -2, toasts: -1 }; everything else in the host keeps the default 0.
2. Popover.native.tsx: levelOf returns HOSTED_LEVEL.notice when hosted.
3. toast-host.layer.native.ts: HOSTED_TOAST_LAYER = { ...TOAST_LAYER, zIndex: HOSTED_LEVEL.toasts, elevation: 0 }. TOAST_LAYER stays as it is (elevation 24 there would cover the lists on Android).
4. ToastHost.native.tsx: read CutByModalContext; when true, use the hosted style and return the layer inside <Portal>; else draw in place as today. Hooks stay in ToastHost.
5. New toast-host/ToastHost.modal.native.test.tsx: drawn once in the modal's host; gone on unmount; raise, action and close work; in place in an app's PortalHost, also one inside a modal; elevation 0 hosted, 24 elsewhere.
6. Run Popover.layers and Popover.modals, toast-host, Toast, Sonner, PullRefresh and scroll-scope.scrollers tests, then the browser drive of r2-ui, checking that notice and toasts really overlap.

Consequences to document and report: in a modal, toasts move from the edge of its content to the edge of the window (as on the web); only the ui theme reaches their content; in an app's raw RN Modal opened inside a library modal they go to the library modal's host underneath.

Tools: r2-ui/lib.mjs needs a checkout at r2-ui/checkout (removed). gates.sh skips gates already at exit 0 in gates.txt, so move that file aside, and recheck its base 1004ad6bb now that main is merged.
No server or background process was started by this agent.

---
Earlier result.md, as it was:

# FUT-8189 + FUT-8190: round 1 (code and screens) fixed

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
- P4, sub:ui: a web nonModal Popover with a function anchor that reads the page, with disablePortal, fails in a server render inside MUI's Popper.
