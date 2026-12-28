# CommandPalette on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The field has no arrow, Enter or Escape handling, and there is no highlighted row to move. React Native reports no arrow key to a text field. It does report Enter, as `onSubmitEditing`, but with no highlighted row Enter has nothing to choose, so on a device it only puts the keyboard away. Rows are chosen by a tap, or by Tab and Enter with a hardware keyboard. Escape still closes in a browser, and the back button on Android.
- The footer keeps the count alone. Its three keyboard hints (`copy.execute`, `copy.navigate`, `copy.close`) describe keys that do nothing here.
- There is no hover wash, and no row follows the pointer; a pressed row shows the wash.
- The soft keyboard's search key puts the keyboard away, to show more of the list. It chooses nothing.
- On Android the field takes the focus 100ms after the modal is shown, because a field focused with its window not yet focusable gets no keyboard. This follows React Native's source and has not been seen on a device.
- It opens and closes with no transition, as the native `Dialog` does; the web slides down.
- The paper is the theme's plain `background.paper`, opaque: React Native has no backdrop blur. The web's is 95% to 98% opaque over a blurred page, and MUI lightens a raised `Paper` in dark mode. The page behind the backdrop is not blurred either.
- The paper is centred, 16 from the edges of the screen, as the native `Dialog` is; the web keeps 32. At 320 wide it is 288, not 256.
- With the keyboard up, the room above the paper gives way first and then the list gets shorter; the web lets the keyboard cover it.
- `width` is dp or a share of the room between the margins, 640 at most as on the web. `maxHeight` is dp or a share of the window, for the whole paper; the list scrolls inside it and the count stays in sight. The web cuts its list and footer at that height.
- A shortcut that does not fit beside the whole label and description takes a line under them, at the row's end; the web keeps it beside them and wraps the words.
- An icon is drawn as given. The web tints it through CSS `color`; React Native has no inheritance, so pass an `<Icon color>` in the ink you want.
- The placeholder is `text.secondary` at full strength (the web fades it to 0.8), and so is the second line of the empty state (the web's `text.disabled`): both are under the 4.5:1 a text needs on the web.
- A placeholder too long for the field ends in an ellipsis; the web's is cut at the field's edge. React Native does not end one by itself, so the words are drawn over the empty field, hidden from a screen reader, and go when something is typed. The field keeps the full words as its placeholder and its name.
- The dialog has no name of its own for a screen reader; the field in it has one.
- The close button is a 24px glyph in a 40px target; the web's is 20px in 30px.
- Text is set in MUI's own numbers (`body1`, `body2`, `caption`); a host that re-themes MUI's typography variants moves the web only.
