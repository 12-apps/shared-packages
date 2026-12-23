# Label on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `tooltip`, `ripple`, `onFocus`, `onBlur` and `className` are absent. Write what the tooltip would say in `helperText`, or put the label in a `Tooltip`: a phone has no hover.
- The web's boolean `glass` and `gradient` are absent: they draw nothing there. Use `variant="glass"` and `variant="gradient"`.
- A press focuses the field only inside a `FormField` or a `FormControl`, and only an `Input` or a `NumberField` whose `id` is the `htmlFor`. Anywhere else the label does nothing when pressed.
- `variant="gradient"` is written in its first stop, the mark too: React Native cannot clip a gradient to text.
- `variant="glass"` has no blur behind it, only its translucent surface and border.
- The hover styles are not drawn.
- `nowrap` and `truncate` both cut plain text at one line with an ellipsis. On the web `nowrap` runs on, and `truncate` alone wraps.
- An icon element keeps its own colour and size. On the web it takes the label's ink through CSS inheritance, which React Native has not: pass an `<Icon size color>` in the ink you want.
- An element child is drawn as it is: it is not cut by `nowrap` or `truncate`, and the label is then not one stop for a screen reader, so a link inside it can be reached.
- In a column the filled, outlined and glass surfaces stretch to its width. Give the column `align="start"` for a surface as wide as its words.
- In a row, a label of several words gives way down to its widest word, as on the web. React Native has no `min-width: auto`, so the label draws each word once more, unseen and unread, and measures the widest: any font, weight, capitals and the reader's own text size count. Its first frame does not give way, so in a tight row the control beside it moves in one frame later.
- That width never beats a `width` or a `maxWidth` in the label's `style`. For one in percent the label holds no least width at all, and beside a field that never gives way its words can break.
- One word, up to 18 letters, never gives way. A longer one (an e-mail) breaks inside the label, where the web lets it run out.
- Words in an element are measured in the label's own type. An element in a larger one can still break a word, and so can plain words that share the label with a long element.
- A test that looks for one word of a label by its exact text finds the unseen copy too: look for the whole label, or by `dataTestId`.
- Inside a `Tooltip`, a label with an `htmlFor` opens the hint on a long press: its tap goes to the field.
- The words of a component child cannot be read (`<Label><Words /></Label>`). Such a label keeps its own width in a row, so pass `style={{ flexShrink: 1 }}` when it is long, and it does not name its field unless it has an `aria-label` or an `accessibilityLabel`.
- The label is never a button nor a stop of the tab order, also with an `onClick`, as a browser's `<label>` is not.
- On iOS the `loading` spinner is the system's small one at every `size`.
- What a screen reader groups, the measured width, the glow and a press opening the keyboard were checked only through react-native-web in a browser, not on a device.
