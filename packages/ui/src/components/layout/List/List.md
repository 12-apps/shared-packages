# List

A plain list, on both renderers: rows in a column with a gap, and nothing
drawn around them (no bullets unless asked for, no indent, no margin). The web draws the
semantic `<ul>` and `<li>`; native draws a `View` with `role="list"` and one
with `role="listitem"` per row.

```tsx
import { List } from '@12-apps/ui/layout/List';

<List gap={1.5} dataTestId="install-prerequisites">
  <List.Item>…</List.Item>
  <List.Item>…</List.Item>
</List>

// A row that is itself a card is the card, as the list item:
<List gap={1.5}>
  <Card accent="warning" surface="transparent" as="li">…</Card>
</List>
```

## Bullets

A list of sentences takes `bullets`: a disc before each `List.Item`, the rows
indented 20px to make room for it.

```tsx
<List bullets gap={0.5}>
  <List.Item><Text>The printer is offline.</Text></List.Item>
</List>
```

Each list decides for its own rows: a plain list inside a bulleted one draws none.

## Props

| prop | type | notes |
|---|---|---|
| `gap` | `number` | between rows, in spacing units (`1.5` is 12px). Default `0` |
| `bullets` | `boolean` | a disc before each `List.Item` and a 20px indent. Default `false`; does nothing with `columns` |
| `columns` | `ListColumns` | column tracks every row shares, below. Without it a row lays out its own children |
| `aria-label` | `string` | the list's accessible name, when the heading above it gives none |
| `testID` / `dataTestId` | `string` | default test id `list` |

`List.Item` takes `children`, a test id and, on any list:

| prop | type | notes |
|---|---|---|
| `py` | `number` | padding above and below the row, in spacing units |
| `bordered` | `'top' \| 'bottom'` | a hairline in the theme's divider along that edge |

With neither it draws nothing but the list's bullet.

## Columns

Rows that end in an action or two look ragged when each row lays itself out:
a row without the button moves its link. Give the list the tracks once, and
each cell the column it sits in:

```tsx
<List columns={{ tracks: [1, 'auto', 'auto'], from: 640, gap: 1.5, stackGap: 1 }}>
  {files.map((file, index) => (
    <List.Item key={file.id} py={1.5} bordered={index === 0 ? undefined : 'top'}>
      <List.Cell column={1}>{file.name}</List.Cell>
      {file.url ? <List.Cell column={2}><Button>…</Button></List.Cell> : null}
      <List.Cell column={3}><Link>…</Link></List.Cell>
    </List.Item>
  ))}
</List>
```

| `columns` | type | notes |
|---|---|---|
| `tracks` | `(number \| 'auto')[]` | a number is a share of the width the others leave; `'auto'` is as wide as the widest cell any row has in it |
| `from` | `number` | the list's OWN width, in px, from which the columns are on; below it each cell takes a line. Without it they are always on |
| `gap` | `number` | between the columns, in spacing units |
| `stackGap` | `number` | between a row's cells while each takes a line, in spacing units |

- `List.Cell` takes `column`, counted from 1, `children` and a test id. Give a
  row's cells in column order, one per column; a missing one leaves its column
  empty and moves nothing.
- In a share the content fills the column, and a word longer than the column
  breaks inside it. In an `'auto'` column the content keeps its own width,
  from the column's start.
- Cells are the row's own children: `py` and `bordered` are on `List.Item` so
  that a row needs no box around them. A cell inside a component of yours is
  fine, a `Box` between the row and its cells is not.
- Crossing `from` restyles the cells and never remounts them. Adding or
  removing `columns` itself does remount the rows: use `from`.
- With `bullets` too, `columns` wins: the list draws no disc and no indent, on
  both renderers.
- A `List` inside a cell is a list of its own: with `bullets` it draws its
  discs, and a list with columns inside a bulleted row draws none.

`Columns` places the children of ONE box; it does not line up separate rows.

## What differs between renderers

See `NATIVE-NOTES.md`.
