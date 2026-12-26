# PhoneInput on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `disabled` turns the country button off with the field. On the web the country can still be changed while the field is off.
- The label sits above the box, as the native `Input` draws it: there is no floating label. `floating` still hides it, and here it stays the field's accessible name, where the web leaves the field with none.
- In the list a country is one line, with its dial code at the end of the row. The web writes the dial code under the name.
- The list is the native `DropdownMenu`: a screen reader hears each country with its dial code, and the chosen one as selected. The keyboard is put away before the list is drawn, and the list is placed again once it has gone.
- `variant="glass"` paints the native `Input`'s flat wash, and the list a plain paper: there is no backdrop blur.
- The country button has no hover wash. It is washed while it is pressed.
- The end icon turns green with a valid number when it is an `Icon` or a text. Another element keeps its own colour.
- A device has no `aria-describedby`: the error, or the helper text, is read as the field's accessibility hint, before the hint a `Tooltip` around the field hands it.
- `formatAsYouType` is web only: the native field writes the number out when it is left, as the web does without it. Masking a `TextInput` while typing moves its caret, which a device cannot set back in the same change.
