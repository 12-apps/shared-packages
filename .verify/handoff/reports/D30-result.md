# d30: FUT-8954, FUT-8956, FUT-8961 - ready for round 1
Head: 3781e5eac97877f2a19da17f84fec0195d0faca2 (branch fix/FUT-8954-alert-dialog-focus, on main e0165302b; local, not pushed, no PR; a wip backup may exist).

## Commits
- 982252db5 fix(ui): show an alert dialog's own focused field (FUT-8954)
- 1cd995a82 fix(ui): count an iOS keyboard as it rises (FUT-8956)
- f9625a72a fix(ui): open a setting's hint on a held mouse (FUT-8961)
- 3781e5eac test(ui): wait for the focus in the new native tests (FUT-8954)

## What changed (packages/ui/src)
- FUT-8954, premise held. `noteField` (platform/focused-field.native.ts) keeps a field only when the focus event is on it (`event.target === focusedField()`), or when an earlier event was on that same, still focused field. The `behind` workaround of AlertDialog is gone. AlertDialogBody brings the dialog's own focused field into view, once per opening.
- Part C held too: Dialog, Dialog with no DialogContent, Drawer and Sheet scrolled for a field behind them (4 red on main). Fixed by the same line.
- FUT-8956, premise held. `useKeyboardTop` on iOS hears `keyboardDidShow` until it hears a will event of its own.
- FUT-8961, premise held. `useTapTarget` hands the focus to the switch as the mouse press ends, not as it starts. Enter on the surface itself does nothing meanwhile. The known limit is out of Tooltip/NATIVE-NOTES.md.

## "Inside", per architecture (read in the code, not tried on a device)
New: `target` is the public instance. Old: `inst.stateNode`, the host instance `TextInput._onFocus` hands to `TextInputState`. react-native-web: the DOM node. The comparison is the same in all three.

## Proof
- Red on main: tests-red-base.txt (2 + 4 + 2 + 2 tests). Green after: tests.txt (all runs 0 failed).
- Stories: before stories-before.txt (HeldRow and HeldTitle red), after stories-after.txt (152 passed, 2 skipped by their existing tag).
- Real mouse held 800 ms in Chromium: before no hint, after the hint opens and the focus lands on the switch with no ring (shots-before.txt, shots-after.txt).
- Shots: /home/user/wt/FUT-8954/.verify/before and /after (light and dark at 667x240, 320, 390, 1280, 1920 for the dialog; light 390 for the holds). Opened: 2 of the 24.
- Gates: gates.txt; types.txt. The first flakiness run failed on 6 of my own lines and was fixed; the first exports:check ran before the build and passes inside it.

## Limits
- The story OwnFieldInView is green on main too: a browser scrolls to a field it focuses by itself. Case 2's red proof is the jsdom test only.
- Nothing was tried on a phone, on either architecture, and no real iOS keyboard.
- Not run: quality:ui-stories (needs the web Storybook build), harness/native, pnpm test:changed. Self-check open: 7, 11, 12 (no ticket for raising the pin in future-pay).
- #1398: merge-tree gives the same conflicts as main alone, none added.

## Defects found
none
