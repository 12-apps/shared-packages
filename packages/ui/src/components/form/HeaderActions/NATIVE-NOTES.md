# HeaderActions on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The menu is the native `DropdownMenu`: it opens from the trigger's left edge and is moved back inside the window, where the web's lines its right edge up with the trigger's.
- A menu row takes its label as text: an action whose `text` is an element shows the words written inside it, and one whose component draws its own words shows none there.
- An `icon` with no colour of its own is drawn in the button's ink only when it is words or the house `Icon`; any other element keeps the colour it has, since React Native has no `currentColor`.
- In a menu row the house `Icon` is drawn in the page's ink. A disabled row greys its label and not its icon, where the web fades both.
