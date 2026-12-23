# Table on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Part A (FUT-7903) only: `Table.native.tsx` draws the header, rows, sorting, row selection and the loading and empty states. It has no `index.native.ts`, no `entries.native.json` entry and no `package.json` export yet, so `@12-apps/ui/data-display/Table` still resolves to the web build under `react-native`; the entry, and the `Form.inline.native.test.tsx` row that comes with it, land with part B (FUT-7904). Until then the static `inlineLevel = false` is asserted in `Table.native.test.tsx`.
- Part B's props are left out of the native types until FUT-7904 draws them: `virtualScrolling`, `rowHeight`, `overscan`, `responsive`, `columnPriorities`, `showColumnToggle` (the column menu), `variant`, `stripeColor`, `glow` and `pulse`.
- Left out for good, as the ticket says: `filterable`, `filterConfig`, `onFilterChange`, `responsiveBreakpoints`, `keyboardNavigation`, `draggableRows`, `onRowsReorder`, `fixedColumns`, `rowStyleConfig`, `hoverable`, `onRowFocus`, `onRowBlur`, MUI's `component` and `sx`, and the children path (a caller's own `TableHead`/`TableBody`): there is no `<table>` element, DOM focus or stylesheet on native.
- Native has no table layout, so the columns are laid out by `Table.layout.ts`: a numeric `width` and a `'Npx'` string are design px on the type scale, a `'N%'` string is that share of the table's measured width, and every other column shares what is left, never below its `minWidth` (or 96). A table whose columns need more than its width scrolls sideways instead of squeezing a column. Any other CSS width (`rem`, `calc()`) has no native meaning and counts as unset.
- `onRowClick` receives `(rowData, index)`: there is no DOM mouse event on native.
- A sorted column shows an arrow glyph after its label; the web's `TableSortLabel` hover hint (the faint arrow on an unsorted sortable column) has no native twin, as there is no hover.
- The ink (header fill, selected row, rules, muted header and empty text) is read from `Table.ink.ts` through the primitives' colour props, so the table follows the current theme; its final colours are FUT-8229's.
