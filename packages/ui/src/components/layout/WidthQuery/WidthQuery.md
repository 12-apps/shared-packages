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

## useMeasure

The same measure as a hook, for a screen that needs the size itself (a
picture scaled to its box, a fit that tightens to its room) rather than a
layout chosen from it. `WidthQuery` and `Columns` are built on it.

```tsx
import { useMeasure } from '@12-apps/ui/layout/WidthQuery';

const { measureProps, width, height } = useMeasure();
const scale = width === null ? 1 : width / 1920;

<Box {...measureProps} width="100%" aspectRatio={16 / 9}>…</Box>
```

| returns | type | notes |
|---|---|---|
| `measureProps` | web `{ ref }`, native `{ ref, onLayout }` | spread on the ONE element to measure; the portable way, on both renderers |
| `ref` | `RefObject` | the measured element; on its own it is enough on the web only |
| `width` / `height` | `number \| null` | the element's border box (padding and border included) in px, dp on native; `null` before the first measure |
| `onLayout` | native only | the layout handler inside `measureProps` |

- **Web**: the size is read in a layout effect, before the first paint, and a
  `ResizeObserver` keeps it current; a resize that changes nothing renders
  nothing. The ref is checked after each render of the component that calls
  the hook: an element it mounts later, or swaps, is measured then; the
  observer is disconnected when the element goes and on unmount, and the last
  size stands. With no `ResizeObserver` the first size stands.
- **Native**: the view's `onLayout`, so the size arrives after the first frame.
  See [NATIVE-NOTES.md](./NATIVE-NOTES.md).
