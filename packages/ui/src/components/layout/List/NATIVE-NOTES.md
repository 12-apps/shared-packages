# List on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The list is a `View` with `role="list"` and each row `role="listitem"`, not a `<ul>` and `<li>`. react-native-web announces it as a list; a device's screen reader reads the roles it supports.
- A row that is a `Card as="li"` is a plain `View` on native, with no `listitem` role: wrap it in `List.Item` where a device must announce it as a row.
