# Command on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- It stands on the layer the native `Dialog` stands on (backdrop, hardware back button, room for the soft keyboard), not on `Dialog` itself, whose body pads what it holds and whose glow and pulse are always the primary colour.
- It opens and closes with no transition, as the native `Dialog` does; the web fades or grows.
- The field has no arrow, Enter or Escape handling, and there is no highlighted row to move. React Native reports no arrow key to a text field. It does report Enter, as `onSubmitEditing`, but with no highlighted row Enter has nothing to choose, so on a device it only puts the keyboard away. `CommandInput` has no `onKeyDown`. Rows are chosen by a tap, or by Tab and Enter with a hardware keyboard. `selectedId` and `selected` still paint a row.
- The soft keyboard's search key puts the keyboard away, to show more of the list. It chooses nothing.
- There is no hover wash; a pressed row shows it.
- On Android the field takes the focus 100ms after the modal is shown, because a field focused with its window not yet focusable gets no keyboard. This follows React Native's source and has not been seen on a device.
- `glass` is the theme's plain paper with the web's hairline: React Native has no backdrop blur, and the web's 10% fill over an unblurred page cannot be read.
- `gradient` is flat, in the gradient's first colour, and every text, icon and hairline on it is the colour's `contrastText`. The web paints the whole gradient, in the ink that reads on all of it.
- An icon is drawn as given. The web tints it through CSS `color`; React Native has no inheritance, so pass an `<Icon color>` in the ink you want.
- A shortcut that does not fit beside the whole label and description takes a line under them, at the row's end; the web keeps it beside them and wraps the words.
- The button that empties the field has a name (`clearLabel`, "Clear search" by default), a 24px glyph in a 40px target, and hands the focus back to the field. The web's is a smaller button with no name.
- The placeholder is `text.secondary` at full strength; the web fades it to 0.42, under the 4.5:1 a text needs.
- A placeholder too long for the field ends in an ellipsis; the web's is cut at the field's edge. React Native does not end one by itself, so the words are drawn over the empty field, hidden from a screen reader, and go when something is typed. The field keeps the full words as its placeholder and its name.
- The dialog has no name of its own for a screen reader; the field in it has one.
- The paper is centred in the window, as on the web, so the field moves down as the search leaves fewer rows and back up when it is emptied.
- `maxHeight` is dp or a share of the window; the web takes any CSS length. The area gets shorter than that while the keyboard is up.
- `onClick` hears a tap anywhere on the paper, not one on the backdrop, which only closes. The web hears both.
- In a browser, `onClick` does not hear a press on a button or a command in `children`: such a control keeps its click to itself. The web hears it.
- In a browser, a click on a row with Alt held runs nothing and does not call `onClick`. The web's row does both.
- `pulse` stands still for a person who asked the device for less motion.
- `className` is web-only; every part takes `style`.
- `searchKeys` changes nothing, as on the web.
- The dark paper is the theme's plain `background.paper`; MUI lightens a raised `Paper` in dark mode.
- Text is set in MUI's own numbers (`body1`, `body2`, `caption`); a host that re-themes MUI's typography variants moves the web only.
- The paper keeps the native `Dialog` margin of 16 to the edges of the screen, where the web keeps 32. At 320 wide the paper is 288, not 256.
