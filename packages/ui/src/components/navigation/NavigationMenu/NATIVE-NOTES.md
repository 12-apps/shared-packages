# NavigationMenu on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no hover: a submenu of a `horizontal` menu opens by a press on its row and closes by a second press, a press outside, Escape or the hardware back button, where the web opens it under the pointer and closes it 150ms after it leaves.
- The flyout of a `horizontal` menu is `Popover`, not `DropdownMenu`: a `DropdownMenu` item has no `description`, `badge`, `href` or `active`, and its `children` replace the list behind a back row, where this menu opens them in place under their parent. `Popover` holds the menu's own rows, so an item looks and acts the same in a flyout as in a column.
- A press on an item with no children closes the flyout it is in, at any depth, on purpose: on the web a nested one leaves it open.
- The gradients of the active row, the logo bar, the collapse control and the badge are one flat tint each, their middle, and nothing is blurred behind the menu.
- A submenu, the collapsed width and a `mega` section appear at once: there is no entrance, slide or width animation.
- `vertical` scrolls its items when its place is shorter than they are, and `horizontal` scrolls sideways when it is narrower, where the web cuts them off. `vertical` is as tall as its parent, so give the parent a height. `mega` does not scroll: put it in a scrolling screen.
- `showDividers` draws an upright line between the items of a `horizontal` menu, where the web's has no width and is not seen.
- `color` draws the accents (the washes, the open ink, the logo bar and the strips of a `mega` section) in `secondary`, or in the text and divider colours for `neutral`, where the web changes nothing. `mega` draws `endContent` after its sections and `showDividers` between the items of each section, where the web ignores both; like the web, `mega` ignores `collapsible`.
- The description is drawn in the secondary text colour at full strength, where the web fades it again to 0.7 and it is hard to read.
- The collapsed logo bar draws the menu icon, as on the web. A collapsed row with no `icon` shows the first letter of its label, named by the whole label, where the web's is empty. On a collapsed rail an item with children opens them beside its row, as the flyout of a `horizontal` menu does under it, where the web's cannot be opened.
- `className`, and an item's `showChevron`, are absent from the native types: there are no classes, and the web accepts `showChevron` without reading it. `style` is the override of the box.
- An item's `target` is `_blank` or `_self`: a device has no frames, and it opens an outside address in the system browser and an address of the app in the app, whatever the target.
- An `href` moves through the host's `NavigationProvider` on a device, so a menu with links needs one. `event.preventDefault()` in `onClick` stops the move.
