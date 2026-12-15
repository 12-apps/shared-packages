# List

A plain list, on both renderers: rows in a column with a gap, and nothing
drawn around them (no bullets, no indent, no margin). The web draws the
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

## Props

| prop | type | notes |
|---|---|---|
| `gap` | `number` | between rows, in spacing units (`1.5` is 12px). Default `0` |
| `aria-label` | `string` | the list's accessible name, when the heading above it gives none |
| `testID` / `dataTestId` | `string` | default test id `list` |

`List.Item` takes `children` and a test id, and draws nothing of its own.

## What differs between renderers

See `NATIVE-NOTES.md`.
