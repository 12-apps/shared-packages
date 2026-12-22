# List on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The list is a `View` with `role="list"` and each row `role="listitem"`, not a `<ul>` and `<li>`. react-native-web announces it as a list; a device's screen reader reads the roles it supports.
- A row that is a `Card as="li"` is a plain `View` on native, with no `listitem` role: wrap it in `List.Item` where a device must announce it as a row.
- `bullets` draws the disc as a `•` text in the row's indent, hidden from the screen reader, on the baseline of the row's first line. Only a `List.Item` draws one: a `Card as="li"` in a bulleted list has none.
