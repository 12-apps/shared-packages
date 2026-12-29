# Table Component

A comprehensive data table component with advanced features including sorting, filtering, pagination, row selection, virtual scrolling, and responsive design.

## Usage

```tsx
import { Table } from '@procurement/ui';

// Basic usage with columns and data
<Table
  columns={columns}
  data={data}
  sortable
  selectable
/>

// With MUI TableContainer (backward compatible)
<TableContainer component={Paper}>
  <Table>
    <TableHead>
      <TableRow>
        <TableCell>Name</TableCell>
        <TableCell>Email</TableCell>
      </TableRow>
    </TableHead>
    <TableBody>
      {data.map(row => (
        <TableRow key={row.id}>
          <TableCell>{row.name}</TableCell>
          <TableCell>{row.email}</TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
</TableContainer>
```

## Props

### Core Props

- **columns** `ColumnConfig[]` - Column definitions for the table
- **data** `any[]` - Array of data objects to display
- **sections** `TableSection[]` - The rows in groups, each under its own heading; takes the place of `data` (see [Comparison](#comparison))
- **rowTestId** `(rowData, index) => string | undefined` - A row's test id: `data-testid` on web, `testID` on native; `index` counts across the sections
- **variant** `'default' | 'striped' | 'glass' | 'minimal' | 'gradient' | 'plain'` - Visual style variant
- **density** `'compact' | 'normal' | 'comfortable'` - Row height/padding density

### Features

- **sortable** `boolean` - Enable column sorting functionality
- **sortConfig** `SortConfig` - Current sort configuration
- **onSortChange** `(key: string, direction: 'asc' | 'desc') => void` - Sort change handler
- **selectable** `boolean` - Enable row selection
- **selectedRows** `(string | number)[]` - Currently selected row IDs
- **onSelectionChange** `(rows: (string | number)[]) => void` - Selection change handler
- **stickyHeader** `boolean` - Keep header fixed when scrolling. Sticks inside the `containerHeight` scroller — set both together, or the header has nothing to stick within
- **fixedColumns** `{ left: 1 }` - Keep the first shown column in sight while the others scroll sideways (see [Comparison](#comparison)); a `left` above 1 and `right` are not supported
- **responsive** `boolean` - Enable responsive column hiding
- **virtualScrolling** `boolean` - Enable virtual scrolling for large datasets
- **loading** `boolean` - Show loading state
- **hoverable** `boolean` - Enable row hover effects
- **labels** `Partial<TableLabels>` - The accessible names the table adds: `sortBy(header)` (default `` `Sort by ${header}` ``), `selectRow(rowNumber)` (`` `select row ${rowNumber}` ``) and `selectAllRows` (`select all`). Any key left out keeps its English wording; a host passes `DATA_GRID_COPY[locale]` or `UI_LABELS[locale].table`

### Visual Effects

- **glow** `boolean` - Add glow effect to the table
- **pulse** `boolean` - Add pulse animation effect
- **glass** `boolean` - Apply glassmorphism effect

### Container Props

- **containerHeight** `number | string` - Fixed height for the scrollable container, with or without `virtualScrolling` — a number is design px, a string is used as given (e.g. `'50vh'`)
- **rowHeight** `number` - Height per row (for virtual scrolling)
- **overscan** `number` - Number of rows to render outside viewport

### Column Configuration

```tsx
interface ColumnConfig {
  key: string;
  label: string;
  sortable?: boolean;
  width?: number | string;
  align?: 'left' | 'center' | 'right';
  priority?: number; // For responsive hiding
  render?: (value: any, rowData: any) => React.ReactNode;
  rowHeader?: boolean; // its cells name their rows
  header?: React.ReactNode; // drawn in place of `label`, which stays the name
  shaded?: boolean; // grounds the header and every cell
  verticalAlign?: 'top' | 'middle' | 'bottom'; // cells and header
  headerVerticalAlign?: 'top' | 'middle' | 'bottom'; // the header alone
  cellLabel?: (value: any, rowData: any) => string | undefined; // the words of a mark
}
```

## Features

### Sorting
Enable sortable columns with click-to-sort functionality:

```tsx
<Table
  columns={columns}
  data={data}
  sortable
  sortConfig={sortConfig}
  onSortChange={(key, direction) => handleSort(key, direction)}
/>
```

### Row Selection
Support single or multiple row selection:

```tsx
<Table
  columns={columns}
  data={data}
  selectable
  selectedRows={selectedRows}
  onSelectionChange={setSelectedRows}
/>
```

### Virtual Scrolling
Handle large datasets efficiently:

```tsx
<Table
  columns={columns}
  data={largeDataset} // 10,000+ rows
  virtualScrolling
  rowHeight={52}
  containerHeight={400}
  overscan={10}
/>
```

Only a numeric `containerHeight` virtualises; a string only sizes the scroll box. On the virtual path:

- **Every row is exactly `rowHeight`** (default 52), whatever the `density`: the density still sets the header and the font size, but not the body's row height or vertical padding. A cell's content is centred vertically and clipped — taller or wider content does not grow the row — so pick a `rowHeight` the tallest cell fits in.
- **Column widths come from the header** (`table-layout: fixed`): a column's `width`, with the columns that declare none sharing what is left. They hold still while rows scroll in and out. **`minWidth` is ignored** on this path; give a column that must not shrink a `width` its content and the density's side padding fit in. With `selectable`, the checkbox column is MUI's 48 wide with MUI's own checkbox padding.
- The rows outside the window are two `aria-hidden` spacer rows at the top and bottom of the `<tbody>`, so `striped` stripes follow the mounted rows rather than the data index.

### Responsive Design
Automatically hide/show columns based on viewport:

```tsx
<Table
  columns={columns}
  data={data}
  responsive
  columnPriorities={[1, 2, 3, 4, 5]}
  showColumnToggle
/>
```

### Comparison
Things across, what they have down: name the rows, group them, shade one
column, and give a mark its words. Every prop works alone, and on web and
native alike:

```tsx
<Table
  variant="plain"
  density="compact"
  columns={[
    { key: 'feature', label: 'Feature', rowHeader: true, minWidth: 140 },
    { key: 'oak', label: 'Oak', align: 'center', cellLabel: words, render: mark },
    { key: 'pine', label: 'Pine', align: 'center', shaded: true, header: <PineHead />, cellLabel: words, render: mark },
  ]}
  sections={[
    { key: 'body', title: 'Body', data: bodyRows },
    { key: 'finish', title: 'Finish', data: finishRows },
  ]}
/>
```

- **`rowHeader`** draws the column's cells as `<th scope="row">`, in the look of any other cell. Set it on one column, and not on one that `responsive` may hide: with it goes the name of every row.
- **`header`** is any node. The column's `label` stays its name for a screen reader, the column menu and the sort button. One that draws nothing (`false`, `''`) leaves the `label` drawn.
- **`cellLabel`** gives the words of a cell that draws a mark. They are read in place of what the cell draws, so leave them out (`undefined`) for a cell that already shows its text, and for one that holds a control.
- **`shaded`** lays the hover ground over the row's own, so a striped or a selected row still shows through.
- **`sections`**: one `<tbody>` each, its `title` in a `<th scope="colgroup">`. A section with no `title` has no heading; one with no rows draws nothing, heading included; when none has a row the table shows its empty state. Stripes start again in each section, its heading counted. Sorting stays the caller's, section by section. With `virtualScrolling` every row is drawn: `containerHeight` still sizes the scroller. The title stays at the scroller's left while the rows scroll sideways.
- **`fixedColumns={{ left: 1 }}`** keeps the labels at the scroller's left while the other columns pass under them. The column is never wider than half of what the table shows: its text wraps, a long word breaks, and a `width` or `minWidth` above that stops there. Its padding counts within its `width`, as `CssBaseline` has it for every cell; on a page without that reset, its `width` is narrower than the same one without the prop. It stands on the `paper` ground with the row's and the header's washes laid again, so put the table on `paper`; under `gradient` it shows each gradient's first stop. Only the first shown column is fixed: a `left` above 1 fixes that one, `right` fixes none, and both warn in development where the bundler gives a `process`. With `virtualScrolling`, which ignores `minWidth`, give the column a `width`. With `selectable` the checkbox column scrolls away first. A control that takes the focus under the column while a key is down is scrolled out beside it, at either side the column is held on, and `focus({ preventScroll: true })` in that key's handler does not stop it; a click on a control partly under the column moves nothing. A row that `renderRow` draws is yours to fix.
- **Long words**: on web a table column grows to its longest word. Draw the text with `<Text wrapAnywhere>` in `render` and `header`, and give the column a `minWidth`, and it breaks inside the column instead. Centre a header of your own with `<Text align="center">`, not with `align="center"` on a `Box` around it: under react-native-web that `Box` lets a long word run past the column.
- **A mark beside text**: put the icon in `<Box direction="row" justify="center">`, or it sits on the text's baseline and makes its row taller.

### Custom Cell Rendering
Customize how cells are rendered:

```tsx
const columns = [
  {
    key: 'status',
    label: 'Status',
    render: (value) => (
      <Chip 
        label={value} 
        color={value === 'Active' ? 'success' : 'default'}
      />
    )
  }
];
```

## Variants

- **default** - Standard table appearance
- **striped** - Alternating row backgrounds
- **glass** - Glassmorphism effect with transparency
- **minimal** - Clean, minimal borders
- **gradient** - Gradient background effect
- **plain** - Rules only: no fill, no rounded corners, no clip of its own, a stronger rule under the header. For a table that sits in a frame the caller draws

## Density Options

- **compact** - Reduced padding for more data density
- **normal** - Standard padding (default)
- **comfortable** - Extra padding for improved readability

**A theme density scales a table once, through `rem()`.** With no `density`
prop, the table's own discrete density stays `'normal'` no matter what the
host theme's density is set to — it is NOT re-picked from the theme. The
theme's density factor still applies, exactly the way it scales every other
size on the page, so a compact theme still gives smaller rows (≈0.9× normal)
and a comfortable one still gives taller ones (≈1.1× normal); it does so by
scaling the `'normal'` row through `rem()`, not by swapping in a different
discrete row-height table. Pass `density` explicitly (or let a viewer's stored
DataViews preference apply it) for a deliberate, second, per-table choice on
top of that.

## Accessibility

- Proper `role="table"` attributes
- `aria-sort` for sortable columns
- `aria-selected` for selectable rows
- Keyboard navigation support (Tab, Arrow keys)
- Screen reader announcements for interactions
- Focus management for interactive elements

## Best Practices

1. **Large Datasets**: Use virtual scrolling for datasets over 100 rows
2. **Responsive Tables**: Set column priorities based on importance
3. **Custom Rendering**: Use render functions for complex cell content
4. **Performance**: Enable `virtualScrolling` for large datasets
5. **Accessibility**: Always provide column labels and proper ARIA attributes
6. **Loading States**: Show loading indicator during data fetching
7. **Empty States**: Provide meaningful empty state messages

## Examples

### Complete Feature Set
```tsx
<Table
  columns={columns}
  data={data}
  
  // Features
  sortable
  selectable
  stickyHeader
  responsive
  virtualScrolling
  
  // Visual
  variant="gradient"
  density="comfortable"
  glow
  hoverable
  
  // Handlers
  onSortChange={handleSort}
  onSelectionChange={handleSelection}
  onRowClick={handleRowClick}
  
  // Container
  containerHeight={400}
/>
```

### Backward Compatible Usage
```tsx
<TableContainer>
  <Table variant="striped" hoverable>
    <TableHead>
      <TableRow>
        <TableCell>Header 1</TableCell>
        <TableCell>Header 2</TableCell>
      </TableRow>
    </TableHead>
    <TableBody>
      <TableRow>
        <TableCell>Data 1</TableCell>
        <TableCell>Data 2</TableCell>
      </TableRow>
    </TableBody>
  </Table>
</TableContainer>
```

On this path the caller supplies its own `TableContainer`, so the rounded clip
is the caller's. Without `stickyHeader` the `<table>` still rounds and clips
itself, as above; with `stickyHeader` the `<table>` does not, and the
caller's own container should carry the radius that used to be the
`<table>`'s (`theme.spacing(1)` at the default theme).
## React Native

`Table.native.tsx` (FUT-7903, part A) draws the same table on React Native
views: the header, the rows, sorting (a header is a button named by
`labels.sortBy`), row selection (checkboxes named by `labels.selectRow` and
`labels.selectAllRows`), and the loading and empty states, from the same
contract (`Table.base.ts`) and the same rules (`Table.model.ts`) as the web.
Native has no `<table>`, so `Table.layout.ts` gives each column one width and
the header and every row draw their cells at it; a table wider than the
screen scrolls sideways. With `containerHeight` the rows scroll, and
`stickyHeader` keeps the header in place over them.

Virtual rows, the column menu and the variants are there too (FUT-7904), and
so is the comparison (FUT-9402). A device has no table roles, so there a
cell of a comparison is named `"<row>, <column>, <value>"`, the value being its
`cellLabel` or its text, and a section's title is a heading (a node there is
read by what it holds). The gaps are in [NATIVE-NOTES.md](./NATIVE-NOTES.md).
