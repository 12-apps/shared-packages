# FUT-8189 + FUT-8190 · round 1 · code · head 7b4fca6a25785b00d9c59b807e663fb3582bb45b

Base 1004ad6b. Own checkout of the head; base results come from the same checkout with `packages/ui/src` (or the one web file) taken from the base. Run by me: 14 native files, 247 passed; 4 web Popover files, 61 passed; scratch tests on head and base; mutants M1 to M4; `native-parity.mjs --check`. Not run by me: the Playwright harness, a type check, any real device. For those I read the author's evidence and say so.

## Checklist

**Surfaces**
- Every user of `Backdrop`: `platform/modal-layer.native.tsx:123` (Dialog, Drawer, Sheet), `platform/anchored-layer.native.tsx:49` (HoverCard, InteractiveTooltip; the only `onPressAt` caller, updated to the new signature), `Popover.native.tsx:72`. `KEEPS_ITS_CLICK`: only Popover's paper. No other caller.
- Press sequences run in jsdom: tap then mouse closes twice for two presses (base: 1 of 2); right button then left closes once; double click answers each press once; bare `click` with no pointer event ignored, as on main. Read, not run: two fingers, pen, touch hold, unmount between down and click; no defect seen.
- Press on the trigger under an open HoverCard, mouse after finger: head presses the child (1), base does not (0). Better, but no test holds it: F3.
- Drag between paper and backdrop presses the parent, on head and on base: F5.
- Notice in a modal: contexts mounted above the modal still reach it (run); a context mounted inside the modal does not, only the ui theme. The ticket names that limit of `Portal` and the notes say it, so it is not a finding.
- Notice in a raw `Modal` opened inside a library modal: F4. App `PortalHost` in a modal, `Portal` in a modal, keepMounted, scrolled anchor: covered by `Popover.modals.native.test.tsx`, green.
- `AnchorWatch`: read. No render loop, one measure per frame while open, freed on close.
- Web `homeOf`: element, virtual object, function giving an element, a virtual object or null, `null`, `undefined`, iframe element and iframe function all render on head as on base. Function giving `undefined`: F1. Anchor known late, in an iframe: F2.
- Device: by reading, `Platform.OS !== 'web'` leaves only `onResponderRelease`, as on main. Not tried on a device.

**Acceptance**
- 1 (notice whole in Dialog and UsableModal): ok. `Popover.modals.native.test.tsx` green here (24), including UsableModal as sheet and as stacked panel; the author's list shows them red on the base. "Whole in the window" is asserted by the harness spec, which I read and did not run.
- 2 (no touch, no focus, hidden): ok. The probe keeps `aria-hidden` and `pointerEvents: 'none'`, now in the style; the unedited nonModal cases of `Popover.native.test.tsx` are green.
- 3 (outside a modal, where it is today): ok. `CutByModalContext` defaults to false and gives `<Notice>` in place; the block "a notice outside a modal" is green.
- 4 (notes, NATIVE.md): ok. Both `NATIVE-NOTES.md` say the new behaviour, the limits included; `native-parity.mjs --check` exits clean with NATIVE.md unchanged.
- 5 (existing tests unedited): ok. `git diff --numstat` on the tests: no line removed from any, but for one in `popover-notice-server.test.tsx` (20 added, 1 removed; no native test of main is edited).
- 6 (tests named, red on base): ok. Written in the new `Popover.modals.native.test.tsx`, not in `Popover.wires.native.test.tsx` as the ticket names; same config, so the place is cosmetic. `tests-red-base.txt` lists them red.
- 7 (comment scope): the server render is met; with `home` not passed to `container`, 10 web cases go red (my M4). `disablePortal`: the author's `inplace-before.txt` and `inplace-after.txt` show opened equal to after resize in the rows I read. `Popover.warning.native.test.tsx` green. The same change brought F1 and F2.
- 8 (mouse click closes once, parent not pressed): ok for a click. Run in jsdom: backdrop gives parent 0, close 1 (base parent 1); with the backdrop's `stopPropagation` deleted 3 cases go red (M3). A drag across the paper's edge still presses the parent, as on main: F5.
- 9 (a button in the paper works): ok. The button case of "written in a Pressable" is green; `stopPropagation` sits on the paper, above the button, in the bubble phase.
- 10 (touch, focus, Escape): ok. `backdrop.native.test.tsx` and `Popover.native.test.tsx` unedited and green; the touch release still cancels its click, and the backdrop has no `tabindex`.
- 11 (no backdrop of its own): ok. `Popover.native.tsx:8,72` imports and uses the shared one; its own copy is gone.
- 12 (parity): ok. Run by me: "ui native parity: clean — 163/193 subpaths, 3271 shared stories run natively".
- 13 (existing tests unedited): ok, as 5; the one removed line is an import that gained `vi`.
- 14 (named tests, a real mouse): ok by reading. `overlays.spec.ts` drives `page.mouse.click` on a popover inside a `Pressable` (`PopoverInside.tsx`, drawn by `OverlaySections.tsx`) and then proves the card does count its own press. Not run by me.
- 15 (touch, then one mouse press): ok. My run: tap plus one mouse press gives 2 closes on head, 1 on base; the author's browser log agrees for Popover and Dialog (`touch-before.txt`, `touch-after.txt`). HoverCard and InteractiveTooltip have no such case: F3.

**Shared-package · The release**
- 1 (types match): ok. Three `fix`, one `refactor` of code this branch added, two `test`, one `docs`.
- 2 (breaking marker): not applicable. `onPressAt`'s signature changed, but `platform/backdrop.native` is no public subpath and its one caller is updated.
- 3 (RELEASE-MAJOR): not applicable, absent from the commits.
- 4 (release-packages.txt): not applicable, no new package.

**Shared-package · What a consumer gets**
- 5 (host-agnostic): ok. pt-BR copy only in the harness and stories; `gates.txt` has agnostic and portability at exit 0.
- 6 (tarball, harness): ok. No export, `files` or `package.json` change; the harness has its page and spec.
- 7 (base, resolvers, stories, native tests): ok. No prop changed; new native stories and tests. `harness/native` not run by me.
- 8 (errors through the logger): not applicable, the diff catches nothing.
- 9 (manifest): not applicable, no host-wired capability; `gates.txt` has wiring at exit 0.
- 10 (one implementation per concept): ok. The diff removes Popover's backdrop copy. A copy left on main is under Siblings.

**Shared-package · Tests and the other half**
- 11 (selection and count): ok. The author's `tests.txt` names its files; the last run on this head is 9 files, 159 passed. Mine: 14 native files (247) and 4 web files (61), green.
- 12 (consumer half): open, as the self-check says: no ticket is named for the future-pay pin raise. The web fix reaches future-pay's web Popover only through that pin. No `nonModal` caller in future-pay today; FUT-7344 is the likely first.

**Frontend · The guidelines**
- Tokens: ok. No colour, spacing, radius or shadow is added; `gates.txt` has ui-tokens at exit 0.
- Container queries, remote assets: not applicable, none in the diff.
- Every state drawn: not applicable, no new state; the look is unchanged.
- Error copy: not applicable, no error state.
- U1 to U7 from images: not judged here, it is the ui round's.

**Frontend · Before anything**
- Screens of main captured: acceptance.md claims base comparisons; the images are the ui round's to judge.
- Every place the control appears: ok, the list under Surfaces.
- Sibling search: done, under Siblings.
- Components are the library's: ok, `Popover`, `Dialog`, `Button`, `Stack`, `Text` in harness and stories.
- Only `@12-apps/ui`: not applicable to library internals; the harness uses one React Native `Pressable`, which the ticket asks for. `multi-device.mjs` is future-pay's and this repo has none.

**Frontend · What a person does**
- Keyboard: ok. Enter and Space on a button, and Enter in a field, inside the paper press the parent 0 times, on head and base (run). Focus paths unchanged, their tests green.
- Scroll: ok. The notice follows a scrolled anchor in a modal (test green).
- Layout jump: ok by reading, the notice takes no room.
- Progress; form keeps what was typed: not applicable, neither is in the diff.
- Every input device: touch, mouse, both orders and right button run; F3 and F5 come from here. Pen and two fingers only read.
- Focus moved for a remote state: not applicable, no focus move added.

**Frontend · The cases a fix was not tried with**
- Small and large: a notice longer than its room is the tested case. Cases not tried that fail: F1, F2, F4.
- Widths, light and dark; contrast; contrast on a raised surface; brand colour and night: the ui round's. The diff changes no colour.
- Touch targets: not applicable, no control added.
- Refusal and retry; network failure; temporary message; terminal message; state cleared on a phase: not applicable, the diff has no request, message or phase.

**Frontend · Copy and audience**
- Reused copy still true: ok, the harness notice text is moved, not changed.
- Staff control or staff instruction on a customer screen: not applicable, a library and its harness.

**Frontend · Fields hidden for a sole option**
- Not applicable: the diff has no field.

**Frontend · What the change took away**
- Everything it did before: no, three cases are lost: F1, F2, F4.
- Refusal made non-final, refusal made final, reader of an older API: not applicable, no request or API in the diff.

**Frontend · A new or changed e2e spec**
- No assertion loosened: ok, `overlays.spec.ts` gains 43 lines and loses none.
- Run on the real harness before the push: claimed in acceptance.md; I did not run it.
- `page.route` globs: not applicable, no route added.

**Frontend · Reuse**
- The tickets' Reuso lines: ok, the shared `Backdrop`, `Portal`, `useModalPortals` and `useFollowedBoxes` are used, nothing rebuilt.
- Fixed in the reused component: ok, the finger-then-mouse fix is in the shared `Backdrop`, so every user gets it.
- No concept re-implemented: ok.

**Common**
- 1 (missing test): F3.
- 2 (each wiring red when deleted): `home` to `container` red (M4), the element's own document red (M2), the backdrop's `stopPropagation` red (M3); the author's `mutants.txt` covers the paper's click, the notice's click, the host flag and the follow. `anchored-layer`'s `at` stays green when replaced (M1, 89 passed): F3.
- 3 (hygiene): none to file from the diff.
- 4 (production ready): not yet. F1 to F4 first. Then yes: no data, network or migration, and a rollback is a pin. Never tried on a device.

**NATIVE.md · How a component is ported**
- 1 (base and types), 2 (metrics), 4 (index and entries): not applicable, no prop, number or subpath added.
- 3 (react-native primitives, explicit `.native` imports): ok.
- 5 (shared stories): ok, parity clean; the new stories are native only, for native parents.
- 6 (native tests): ok but for F3.
- 7 (NATIVE-NOTES): ok, updated.

**What the self-check got wrong**
- "11 modals" is 10 (F6).
- Shared-package 12 was honestly left open and still is.
- It took the wirings as covered: `anchored-layer`'s `at` is not (F3), and an anchor function giving `undefined` was not tried (F1).

## Findings

### F1 — Web notice: a function anchor that gives `undefined` crashes the page
vs main: worse
blocking: yes

`packages/ui/src/components/data-display/Popover/Popover.notice.tsx`, `homeOf`: `held !== null && 'ownerDocument' in held` throws for `undefined`. Run with `<Popover open nonModal anchorEl={() => undefined}>`: head throws `TypeError: Cannot use 'in' operator to search for 'ownerDocument' in undefined`; base renders. The type of `anchorEl` does not allow `undefined` from the function, but `() => refs.current[i]` or `() => map.get(id)!` type-checks and gives it. The new tests cover `() => null` only.
Fix: treat any empty result as no element, and add the `undefined` case beside "a function that gives nothing yet".

### F2 — Web notice: an anchor in an iframe that is known only after the mount is drawn in the wrong document
vs main: worse
blocking: yes

Same function. With `keepMounted` and one stable function that gives `null` at the mount and later a button inside an iframe, head keeps the notice in the outer page's body; base draws it in the iframe's (run on both). The container is now a function memoised by the anchor's identity, asked once when the portal mounts; on main it was worked out again at each render. Narrow: it needs `keepMounted` (or open at the mount), a stable function and another document. In one document nothing changes.
Fix: ask again when the popover opens, or give `Popper` the element's own body once the function answers. Add a test.

### F3 — No test holds where the click fallback landed in HoverCard and InteractiveTooltip
vs main: better
blocking: yes

Blocking by common 1 and 2: a behaviour of this diff with no test. `packages/ui/src/platform/anchored-layer.native.tsx`, `pressAt`: with `at` replaced by the event's `locationX` and `locationY`, which a click does not have, all 89 tests of the anchored layer, Backdrop press, HoverCard and InteractiveTooltip files stay green. What a person loses is real. Run: open HoverCard on a Button, a finger, then a mouse press on that Button under the layer: head presses the Button once more, the mutant and the base do not.
Fix: that case in `anchored-layer.native.test.tsx` or `HoverCard.native.test.tsx`. The code is right.

### F4 — A notice in a plain `Modal` opened from inside a library modal goes to the window under it
vs main: worse
blocking: yes

`Popover.native.tsx`, `NonModalPopover`, reads `CutByModalContext`, and React context passes through a React Native `Modal` that has no host. Run with `<Dialog><Modal visible><Popover nonModal open/></Modal></Dialog>`: on base the notice is inside the `Modal` it is written in; on head it is in the Dialog's layer, under that window, so an opaque one hides it. A `DropdownMenu` or `ContextMenu` opened in a Dialog has the same path by reading (`component` and `icon` take nodes). The author knew: Popover's NATIVE-NOTES says so and asks for a `PortalHost` there. Neither ticket accepts it, and no caller exists today.
Fix: give `CutByModalContext` false inside the library's own hostless modals (DropdownMenu, ContextMenu). An app's raw `Modal` has no such seam; if the note is to be the answer there, that is the orchestrator's ruling to record.

### F5 — A drag across the edge of the paper still presses the parent
vs main: same
blocking: no
cause: visible on the merge base (run: same counts), written by Thompson in e7193a458 (FUT-7272, #1389).

A browser sends the click of a drag to the common ancestor of where it began and ended, here `TopLayer`'s view, over both the paper and the backdrop, and nothing stops it there. Run in jsdom with the click sent to that ancestor: selecting text in the paper and letting go outside gives parent 1, close 0; pressing the backdrop and letting go on the paper gives parent 1, close 1. Same on base. Acceptance 8 speaks of a click on each, which holds. Stopping the click one level up would cover this case too.

### F6 — acceptance.md counts 11 modals, the test has 10
vs main: cosmetic
blocking: no

`MODALS` in `Popover.modals.native.test.tsx` has 10 rows. AlertDialog, named in the brief, is not one; it is drawn by Dialog.

## Siblings
- A click on the paper presses the `Pressable` the overlay is written in, in Dialog, Modal, UsableModal, StackedModal, Drawer and Sheet: run on head, 1 press each. This is FUT-8190's defect with the paper not covered; on main already, from 43ce1aca2, 3ea72ec80, da995133a, 10bd09049 and 1b9b1493b. ONE root-cause ticket: stop the click in the shared layer, which would also settle F5.
- `layout/ContentToolbar/MultiSelectMenu.native.tsx:271` has a private `Backdrop` that solves finger-then-mouse its own way; on main from 6a524c787 (#1437). DropdownMenu, ContextMenu, PickerSheet and UsableModal draw their backdrop with a `Pressable`. One ticket for all on the shared `Backdrop`; FUT-8119 already moves StackedModal, UsableModal and DropdownMenu.
- `pointerEvents` passed as a prop, deprecated, in 20 other native files (Lightbox, Carousel, DataViews, StackedModal, QrCamera, TutorialOverlay and others); on main. StackedModal's still warns in this diff's own test run. One hygiene ticket.

## Cleanup
My checkout `r1-code/head` removed; the author's worktree is listed, at 7b4fca6a, with no tracked change and its node_modules resolving; every run was in the foreground, none left; no slot was claimed.
