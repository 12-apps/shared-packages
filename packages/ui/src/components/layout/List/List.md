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
| `bullets` | `boolean` | a disc before each `List.Item` and a 20px indent. Default `false` |
| `aria-label` | `string` | the list's accessible name, when the heading above it gives none |
| `testID` / `dataTestId` | `string` | default test id `list` |

`List.Item` takes `children` and a test id, and draws nothing but the list's bullet.

## What differs between renderers

See `NATIVE-NOTES.md`.
