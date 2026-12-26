# FUT-8189 + FUT-8190, round 1, screens, head 7b4fca6a2, base 1004ad6bb

Driven in Chromium on own builds of head and base. "Native" is react-native-web. That cannot prove real devices, Android Back, VoiceOver or TalkBack, the old or new architecture, or a real keyboard.

## Checklist

**Setup**
- Own checkout at 7b4fca6a and base at 1004ad6b, both clean. Native and web Storybooks of both built with exit 0 and served from my checkout on 7461 to 7464. ok.

**Acceptance**
- 1, notice whole, at its anchor, in the window: ok at 390x800 while the anchor is in view (gap 8, dx 0, never cut, always in the window; the base cuts it). NOT met once the anchor scrolls out of view: F1.
- 2, no touch, no focus, hidden: ok. `aria-hidden` and no touch target in all 13 homes at 390; Tab never stops on it in dialog, popover and plain page at 1280.
- 3, outside a modal as today: ok. My `plain` case measures the same as the base, and stories NearEachEdge, TallContent and Notice are pixel-identical at 4 widths and 2 themes.
- 8, click on the backdrop closes once, parent not pressed, paper text neither: ok at 390 and 1280. A drag from paper to backdrop does press the parent: F2.
- 9, a button in the paper works: ok, by mouse and touch; a field and a nested popover too.
- 10, a touch outside presses nothing under, focus never on the backdrop, Escape closes: ok for Popover at 390 and 1280.
- 15, dismiss by touch, then one mouse press closes: ok, once, and also mouse then touch.

**Surfaces**
- Backdrop press sequences, 21 on Popover: mouse, touch, hold, pen, two fingers, Escape each close once; right, middle and synthetic click close nothing. Double click calls `onClose` twice, as on the base. Popover closed by its caller between press and release: mouse presses nothing; touch presses the card, as on the base. No line worse than the base.
- Other users of the overlay layer (dialog, sheet, alert, usable, stacked, hover card, interactive tooltip, multi select, right drawer at 1280 by mouse, touch, touch then mouse): same as the base, no double or lost close that the base does not have.
- Notice in dialog, drawers, sheets, usable, stacked, alert, app PortalHost, Portal, a modal from a Portal, popover: placed right with the anchor in view; `host`, `portal` and `plain` same as the base.
- Notice follows its anchor: ok for move, resize, rotation (viewport swap), open at mount, keepMounted, 9 fast toggles; frame loop 0 when closed. Scroll out of view: F1. My story did not prove an anchor that returns after unmounting. A real keyboard cannot be proved here.
- First focus and Tab: same ring as the base in dialog and page. In a popover with a notice open at mount the base focused the scrolling paper first and the head focuses the first button. Not worse.

**Acceptance, second part**
- 4, notes: ok. Popover and Portal notes describe the modal's host, measuring on every frame, the modals with no host and the context limit. They omit what F1 shows. `NATIVE.md` is unchanged because it does not carry these notes; the author's ledger gate reads exit 0 (read, not run by me).
- 5 and 13, existing tests unedited: ok. The test diff only adds cases; its one removed line is an import. Run by me at this head: 6 native files, 115 passed; 2 web files, 43 passed.
- 6 and 14, tests asked for: present, in `Popover.modals.native.test.tsx` instead of `Popover.wires.native.test.tsx`, as acceptance.md says. Harness cases read, not run by me; the author's log says 33 passed.
- 7, comment items: ok. Server test green. `disablePortal`: 8 anchor kinds, with and without it, same place as the base, resize included. The fresh-module warning test passes; one "props.pointerEvents is deprecated" line still prints in the modals test, in the UsableModal case, source not traced.
- 11 and 12: ok. `Popover.native.tsx` uses the shared `Backdrop` only; `native-parity.mjs --check` run by me: exit 0, 163 of 193.

**Surfaces, second part**
- Order over other portals: toast, tooltip and a nested dark theme are the same as the base. An open Autocomplete list is not: F3. Select, DropdownMenu and other menus opened over a notice were not driven.
- Web anchors: element, virtual, function, null, iframe, each with `disablePortal` on and off: same as the base, no console errors. Hydration: no recoverable error in 8 cases, in jsdom only, never in a browser.

**Stories, at 320, 390, 1280, 1920, light and dark**
- NoticeInDialog: whole and at its button. At 390 it covers part of "Salvar".
- NoticeInSheet: whole. It is clamped up, so it covers its own button and all of "Salvar".
- NoticeInUsableModal: the same cover at 320 and 390; clear at 1280 and 1920.
- NoticeInStackedModal: whole, in place, "Salvar" clear.
- For the orchestrator, about that cover with the anchor in view: acceptance 1 asks for the notice whole, inside the window, with a footer, so I do not count it as a finding. But acceptance.md declares only that the notice "can cover its button, as it did before", and covering "Salvar" is new. In my own story, UsableModal at 320x440 and 390x440: "Salvar" is hidden at 9 of 9 points on the head and 0 of 9 on the base. Presses still pass through.
- InsideAPressedCard: ok, closed and open; the popover is whole, at "Detalhes".
- NearEachEdge, TallContent, Notice, and 19 web stories: 176 closed and 176 open comparisons, all pixel-identical to the base.
- Only library components: ok in the stories, no `sx`, `style` or hex. The harness `PopoverInside.tsx` uses a raw `Pressable`, which FUT-8190 asks for.
- "How a component is ported": no new component, so most steps are not applicable; native stories, tests and notes are added.

**shared-package**
- 1: ok. Three `fix(ui)` commits for the user-visible changes; the rest are `test`, `refactor` and `docs`.
- 2: ok, no breaking change seen in the diff or the commits.
- 3: not applicable, no major. 4: not applicable, no new package.
- 5: ok. The author's agnostic and portability gates read exit 0 (read, not run by me); the pt-BR text is only in stories and the harness.
- 6: ok by reading. Exports gate exit 0 in the author's log; harness sections and spec added. I did not pack a tarball.
- 7: native resolver, stories and tests present. The harness passed in the author's log, not run by me. `quality:ui-stories` was not run to its end by the author; CI makes it.
- 8: not applicable, the diff catches no error. 9: not applicable, no host-wired capability; wiring gate read exit 0.
- 10: ok. Popover drops its own backdrop for the shared one. The remaining copy is in Siblings.
- 11: I ran only the touched files (counts above), not `pnpm test:changed`; the author reports 84 native and 4 web files.
- 12: open. The author's own self-check says no future-pay ticket is named for raising the `@12-apps/ui` pin. Not a screen defect; for the orchestrator before the merge.

**frontend**
- The guidelines: tokens ok, no hex in the drawn code; container queries and remote assets not applicable; loading, empty, error and disabled not applicable to a notice. U1 to U7 judged by eye from the shots, not by `viewport-screenshots.mjs`: F1 and F3.
- Before anything: ok. The base was built and shot at the same widths; the modals and other `Backdrop` users were each opened; siblings are listed; no new library component. `multi-device.mjs` is a future-pay script, not applicable here.
- What a person does: keyboard, mouse, touch and pen driven, with Escape and the Tab ring ok. Scroll: F1. Progress and forms not applicable.
- The cases a fix was not tried with: long notices, short windows and small text driven; brand colour not tried. Contrast was not measured with Q1; the outside-modal papers are pixel-identical to the base and the diff changes no colour. Touch targets: none added. Network lines not applicable.
- Copy and audience: not applicable, no copy ships.
- Fields hidden for a sole option: not applicable.
- What the change took away: a readable title or footer while scrolling (F1) and a readable list (F3). Nothing else found.
- A new or changed e2e spec: only additions, no assertion loosened. Run on the harness by the author, not by me. No route added.
- Reuse: ok, shared `Backdrop`, `Portal` and `useFollowedBoxes`.

**common**
- 1: tests missing for F1 (a notice whose anchor leaves the view) and F3 (a list opened over a notice). Both belong with the fixes.
- 2: I ran no mutants. The author's `acceptance.md` names mutants caught; read only.
- 3: F2 and the siblings are tickets, not this round's work.
- 4: production ready? Not yet: F1 and F3. Real devices and screen readers are not proved.

**What the self-check got wrong**
- Row 1 says the notice is drawn "at its anchor"; its evidence is only with the anchor in view (F1).
- Row 1 declares only that the button can be covered; "Salvar" is covered too.
- No row covers a list opened over the notice (F3).

## Findings

### F1 — In a modal, a notice whose anchor scrolls out of view stays pinned over the modal's title or its footer button
vs main: worse
blocking: yes
Steps: in a library modal with content that scrolls, open the notice and scroll until its anchor leaves the view. The notice stops at the window's edge instead of leaving with its anchor.
- Up, Dialog 390x600: it covers the title "Editar item" and stays there to the end of the scroll. Same in Dialog at 1280 and UsableModal at 390.
- Down, 390x600: it covers part of "Salvar" in Dialog and all of "Salvar" in UsableModal.
- By measure at 390x800 also in both drawers, side sheet, stacked, alert, a modal from a portal, and popover (gap to the anchor 22 to 154 instead of 8).
On the base the notice scrolls away with its anchor and is cut by the modal; title and footer stay clear. Contradicts acceptance 1, "at its anchor".
Cause, by reading: the notice is now drawn in the modal's host, `AnchorWatch` re-places it each frame, and the clamp to the window keeps it in view with no check that the anchor still is. `NATIVE-NOTES.md` does not state this.
Shots in `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r1-ui/x/`: `A.png` (head, base, head at the end, base at the end), `B.png`, `E.png` (head, base, head, base).

### F2 — A drag from the paper to the backdrop, or back, presses the parent
vs main: same
blocking: no
cause: present on the merge base. The browser fires the click on the common ancestor inside the `Modal`, which neither `Backdrop` nor `KEEPS_ITS_CLICK` covers. The overlay stays open. Not a U1-U7 defect; a ticket.

### F3 — In a modal, an open notice covers the options of a list opened after it
vs main: worse
blocking: yes
Steps: Dialog at 390x800, notice open, type "a" in an Autocomplete whose list drops over the notice. On the head the notice is drawn over the list and hides the option "Banana". On the base the list is over the notice and both options can be read. A click where "Banana" is still picks it, on both.
Limit: I moved the anchor up by 70 px with a style so that the two overlap; in my story's own layout they do not. Any modal with the field just above the notice's button gives the same overlap.
Cause, by reading: the notice is now in the modal's portal host with `zIndex.tooltip`, beside the list, and I found no z-index set in the native Autocomplete files. On the web the list has `zIndex.tooltip` too (`Autocomplete.parts.tsx:25`), so by reading the one opened last is on top; not driven on the web.
Shot: `/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r1-ui/x/S-over.png` (first two: base, head).

## Siblings
- `components/layout/ContentToolbar/MultiSelectMenu.native.tsx:268` has its own `Backdrop`: a click or touch on it closes the menu and presses the parent. Same on the base.
- Dialog, Sheet, AlertDialog, UsableModal, StackedModal, HoverCard and InteractiveTooltip: a click on the paper presses the parent. Same on the base.

## Cleanup
Stopped my 4 servers and their wrappers by PID (18998 to 19006, ports 7461 to 7464 free); removed my two checkouts, `checkout` and `base`; nothing of the author touched.
