# List on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The list is a `View` with `role="list"` and each row `role="listitem"`, not a `<ul>` and `<li>`. react-native-web announces it as a list; a device's screen reader reads the roles it supports.
- A row that is a `Card as="li"` is a plain `View` on native, with no `listitem` role: wrap it in `List.Item` where a device must announce it as a row.
- With `columns`, the rows line up by measuring: the first frame is one cell per line, then the columns, since the list and its `'auto'` cells know their widths only after their first `onLayout`; an `'auto'` cell that grows, shrinks, comes or goes moves its column one frame later. The web's subgrid does both before the paint.
- With `columns`, a list whose `'auto'` columns leave the shares no width keeps one cell per line even from `from` up, where the web wraps the `'auto'` cells' text to fit.
- With `columns`, a list whose columns do not fit tries them when its width or a cell's content changes: where the list limits a content, the columns can show for a frame or two before the rows stack.
- With `columns`, an `'auto'` label that gets too long and goes back before its stacked width is told (up to 20 ms, measured in Chromium), within 1 second of its row lining up (the first mount included), can leave the row stacked until that cell's own width changes: a new render, a wider list or another cell's change does not free it.
- `bullets` draws the disc as a `•` text in the row's indent, hidden from the screen reader, on the baseline of the row's first line. Only a `List.Item` draws one: a `Card as="li"` in a bulleted list has none.
