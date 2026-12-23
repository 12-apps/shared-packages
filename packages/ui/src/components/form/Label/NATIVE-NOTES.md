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
- In a row, a label of several words gives way down to its widest piece, as on the web. React Native has no `min-width: auto`, so the label draws its pieces once more, unseen and unread, with its own padding, border, gaps, mark and icon room and those of the caller's `style`, and measures that: any font, weight, capitals and the reader's own text size count. A padding, a margin or a gap in percent is not counted, so with one the words can break or leave the label. Its first frame does not give way, so in a tight row the control beside it moves in one frame later.
- A piece ends at a space, at U+200B, after a hyphen that has a letter or a digit before it, after an en dash, on both sides of an em dash and between Chinese, Japanese or Korean characters: the places where Chromium was seen to break the drawn text. It does not end at a no-break space, at the sign of a negative amount or at a slash, so `R$ 1.234,56`, `-1.234,56` and `CPF/CNPJ` stay whole. Where iOS and Android break was not seen on a device. By Unicode's rules one may keep digits joined by a hyphen whole (`0001-90`), and would then cut them inside the label in a very tight row.
- A Japanese label beside a control that never gives way goes down to one character a line.
- A `Button` keeps its width on a device, where the web's wraps its words. So in a very tight row a label with a long word, or with an element beside its words, can push the button past the edge where the web's stays in.
- That width never beats a `width` or a `maxWidth` in the label's `style`. For one in percent the label holds no least width at all: beside a field that never gives way it can go down to one letter a line, and its words can leave it and lie over the field. Give such a label a width in points.
- One piece, up to 18 letters, never gives way. A longer one breaks inside the label, between two letters, where the web keeps it whole: an e-mail, a web address, words joined by slashes (`Entrega/retirada/consumo`).
- Text beside a `Text` or another element is drawn side by side with it, as in the web's inline flex box, not in one line of words. Each run and each `Text` keeps its own widest piece, in its own type and with its own padding, margin, border and `width` in numbers, and the label is never narrower than all of them together. A piece that runs from a `Text` into one nested in it is kept whole. A `Chip`, an icon, a `Stack` of texts or another element of one word keeps the width it is drawn at. A `Text` with a `maxWidth` under its widest word breaks the word inside it, where the web lets it run out.
- An element of several words that is not a `Text` (a `Link`) is measured in the larger of the label's type and the body's. One that draws its words larger still can break a word.
- A test that looks for one word of a label by its exact text finds the unseen copy too: look for the whole label, or by `dataTestId`.
- Inside a `Tooltip`, a label with an `htmlFor` opens the hint on a long press: its tap goes to the field. `disabled`, a tap opens the hint too, the field is not focused and the label's own `onClick` is not called.
- The words of a component child cannot be read (`<Label><Words /></Label>`), nor those of a `Text` or a link with one in it. Such an element keeps the width it is drawn at in a row, so it does not wrap there: write the words in the label itself when they are long. A label with a component child does not name its field unless it has an `aria-label` or an `accessibilityLabel`.
- The label is never a button nor a stop of the tab order, also with an `onClick`, as a browser's `<label>` is not.
- A label that gains or loses its press after it is mounted (`onClick`, or an `htmlFor` that finds its field) mounts its children again, so a child with a state of its own loses it. The web keeps it. Give the label the same press from the start.
- On iOS the `loading` spinner is the system's small one at every `size`.
- What a screen reader groups, the measured width, the glow and a press opening the keyboard were checked only through react-native-web in a browser, not on a device.
