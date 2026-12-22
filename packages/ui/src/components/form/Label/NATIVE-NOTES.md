# Label on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `tooltip`, `ripple`, `onFocus`, `onBlur` and `className` are absent. Write what the tooltip would say in `helperText`: a phone has no hover.
- The web's boolean `glass` and `gradient` are absent: they draw nothing there. Use `variant="glass"` and `variant="gradient"`.
- A press focuses the field only inside a `FormField` or a `FormControl`, and only an `Input` or a `NumberField` whose `id` is the `htmlFor`. Anywhere else the label does nothing when pressed.
- `variant="gradient"` is written in its first stop, the mark too: React Native cannot clip a gradient to text.
- `variant="glass"` has no blur behind it, only its translucent surface and border.
- The hover styles are not drawn.
- `nowrap` and `truncate` both cut plain text at one line with an ellipsis. On the web `nowrap` runs on, and `truncate` alone wraps.
- An icon element keeps its own colour and size. On the web it takes the label's ink through CSS inheritance, which React Native has not: pass an `<Icon size color>` in the ink you want.
- An element child is drawn as it is: it is not cut by `nowrap` or `truncate`, and the label is then not one stop for a screen reader, so a link inside it can be reached.
- In a column the filled, outlined and glass surfaces stretch to its width. Give the column `align="start"` for a surface as wide as its words.
- The label is never a button nor a stop of the tab order, also with an `onClick`, as a browser's `<label>` is not.
- On iOS the `loading` spinner is the system's small one at every `size`.
- What a screen reader groups, the glow and a press opening the keyboard were checked only through react-native-web in a browser, not on a device.
