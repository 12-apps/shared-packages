# Columns

Columns by the box's OWN width, on both renderers.

One column while the box is narrower than `from`; from `from` up, the children
sit side by side in the given fractions. The threshold is the width the box is
GIVEN, never the window's, so a narrow pane on a computer stacks the way a
phone does (`components-guidelines.md`: a component answers to the space it is
given). It replaces a screen's `containerType` + `@container (min-width: …)`
grid in `sx`, which no native renderer can read.

```tsx
import { Columns } from '@12-apps/ui/layout/Columns';

<Columns columns={[3, 2]} from={760} gap={2} align="start">
  <InstallCard />
  <WaitingCard />
</Columns>
```

## Props

| prop | type | default | notes |
|---|---|---|---|
| `columns` | `number[]` | — | each column's share once wide: `[3, 2]` is `minmax(0, 3fr) minmax(0, 2fr)`. A share that is not a positive number reads as `1`; `[]` is one column |
| `from` | `number` | — | the box width, in px, from which the columns sit side by side (`>=`) |
| `gap` | `number` | `0` | between columns and between rows, in spacing units |
| `align` | `start` `center` `end` `stretch` | `stretch` | where a column shorter than its row sits; does nothing in one column |
| `children` | `ReactNode` | — | one child per column; an extra child starts a new row, as a grid flows |
| `testID` / `dataTestId` | `string` | — | on the outer box |

## How each renderer decides

- **Web**: an `inline-size` container (named per instance, so a nested
  `Columns` answers to its own box) around a CSS grid that is `minmax(0, 1fr)`
  until `@container <name> (min-width: <from>)`, then the fractions. `from` goes
  through `rem`, as every design length does.
- **Native**: Yoga has no grid and no container query, so the box measures
  itself with `onLayout` and, from `from` up, lays each row out as a flex row
  whose columns are `flexGrow: <share>`, `flexBasis: 0`, `minWidth: 0` — the
  flex reading of `minmax(0, <n>fr)`. Before the first measure it is one
  column, the web's own narrow default. See [NATIVE-NOTES.md](./NATIVE-NOTES.md).

Tests: `__tests__/Columns.test.tsx` (web, the declared rules),
`Columns.native.test.tsx` (native, 390 and 1280), and the
`Layout/Columns/Tests` story, which measures the painted boxes below and above
the threshold on both Storybooks.
