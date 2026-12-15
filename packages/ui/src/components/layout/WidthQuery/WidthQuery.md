# WidthQuery

A box that tells its children how wide it is, on both renderers. It replaces a
screen's `containerType` + `@container (max-width: …)` rules in `sx`, which no
native renderer can read, where the layout is more than `Columns` draws (a row
whose trailing chip drops under its words, a mark that moves into a corner).

```tsx
import { WidthQuery } from '@12-apps/ui/layout/WidthQuery';

<WidthQuery>
  {(width) => {
    const stacked = width === null || width < 444;
    return rows.map((row) => <Row key={row.id} row={row} stacked={stacked} />);
  }}
</WidthQuery>
```

| prop | type | notes |
|---|---|---|
| `children` | `(width: number \| null) => ReactNode` | the box's own width in px; `null` before the first measure |
| `testID` / `dataTestId` | `string` | |

Decide the whole list's layout once, from this one width, so every row agrees.

- **Web**: a plain block; the first width is read in a layout effect, before
  the first paint, and a `ResizeObserver` keeps it current.
- **Native**: a `View` that reads `onLayout`. See [NATIVE-NOTES.md](./NATIVE-NOTES.md).
