# DataGrid on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Native has no `<table>`, so the columns are laid out by `DataGrid.layout.ts` on the native Table's `layoutColumns`: a number above 1 and a `'Npx'` string are design px on the type scale, a number of 1 or less and a `'N%'` string are that share of the grid's measured width less the checkbox and chevron columns, and `maxWidth` in design px holds a column. A grid whose columns need more than its width scrolls sideways. Any other CSS width (`rem`, `calc()`) counts as unset.
- Left out of the native types: `sizeMode`, `footerHeight`, `stickyFooter`, `virtualizeColumns` and `editing` (cell and row editing), and every HTML attribute; style the grid with `style`, name it in tests with `testID` or `data-testid`.
- Column fields the native grid ignores: `pin` (pinned columns), `enableFilter`, `enableResize`, `enableReorder`, `enableEdit`, `editor` and `filterComponent`. Client filtering through `filtering.filters` and `filterPredicate` still runs, as on the web; the grid draws no filter UI on either.
- `ariaDescription` is not drawn: React Native has no `aria-description`.
- Past 100 rows (with `virtualizeRows` not `false`) the body is a `FlatList` at one fixed pitch, the row height. A text cell is cut to the lines that fit the row; a number, a `number` column or a `currency` column is never cut. With no `style.height` the virtual body is 10 rows tall; with one, the body fills it under the header. While any row is expanded the list measures rows itself instead of by the pitch.
- The header stays put over the rows through `ScrollView`'s `stickyHeaderIndices` (the web uses CSS `position: sticky`), so `stickyHeader` holds on the plain body; the virtual body's header is drawn above the list and always stays.
- An unsorted sortable column shows the quiet `UnfoldMore` glyph at all times, as there is no hover; a sorted one shows its arrow in the primary colour.
- `aria-sort` reaches only the web. On a device the sort button's name carries the direction instead ("Ordenar por Nome, ordem crescente"), from `sortedLabel` in `platform/sort-a11y.ts` and the copy's `sortedAscending`, `sortedDescending` and `notSorted`.
- The sort button is drawn at least 40 px each way, reaching over its cell's vertical padding so the header stays 56 px. The expand press area is the control column (48 px) by the row's base height above its 1 px rule, so the row stays 52 px; a row shorter than 40 px reaches the rest through `hitSlop` and is never grown to hold it.
- Keyboard cell navigation is the browser's on react-native-web (each cell is `tabIndex -1`, as on the web); a device has no keyboard for it.
- The pinned row's faint fill is left out in dark mode, as on the web; its accent bar and its spoken label stay.
