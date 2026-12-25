# NativeSelect on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- It is the library's native `Select`, not the system's picker: React Native has none in its core. The gaps of `form/Select` are its gaps too.
- The test id is on the field's root, `<id>-select` on what is pressed and `<id>-option-<value>` on each option; on the web the id is on the `<select>`.
- With `fullWidth={false}` the field is at least 160px wide and never wider than its parent, unless the parent is under 160px. The web's is as wide as its longest option.
- The field's height is `Select`'s for the size, from the theme; the web's is MUI's own, at least 40px.
