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
| `children` | `ReactNode` | — | one child per column; an extra child starts a new row in one column, as a grid flows |
| `testID` / `dataTestId` | `string` | — | on the outer box |

Where the box sits, the same on both renderers (`width: 100%`,
`flexShrink: 1`, `minWidth: 0`):

- **In a column parent** (a page, a card, a `Box align="center"`) it takes the
  parent's full width.
- **In a row parent** (a `Stack direction="row"`) it takes what its siblings
  leave and shrinks with the row. How much a sibling yields is that sibling's
  own `flexShrink`: a web `Text` gives a little, a native one gives none.
- **Under a box with no definite width** (a `maxWidth` box inside a centred
  one) it is as wide as its content, never 0. To have the columns there, give
  that box a width (`width="100%"` with its `maxWidth`).

## How each renderer decides

Both measure the box itself, never the window, and keep every child mounted:
crossing `from` and a sibling coming or going only restyle the layout.

- **Web**: a CSS grid, `minmax(0, 1fr)` until the box is `from` wide, then the
  fractions (`minmax(0, <n>fr)` each). The box measures its width in a layout
  effect (so the first paint is already right) and then through a
  ResizeObserver. `from` goes through `rem`, as every design length does, so a
  larger base font raises it. The children are the grid's own items.
- **Native**: Yoga has no grid, so the box measures itself with `onLayout`.
  Every child sits in a cell that is a direct child of the box, keyed by the
  child's own key. Below `from` (and before the first measure) the box is a
  column. From `from` up it is a wrapping row, and each cell is its column's
  width in px: the measured width less the gaps, split by the shares. An extra
  child wraps to a new line one column wide, as the grid flows it. The cells
  leave one px of the line free for a rounded measure, and a new measure
  within a px of the last (on the same side of `from`) is ignored, so a box
  its cells size settles instead of shrinking a px at a time. See
  [NATIVE-NOTES.md](./NATIVE-NOTES.md).

Tests: `__tests__/Columns.test.tsx` (web: measured width, threshold, resize, a sibling coming or going),
`Columns.native.test.tsx` (native, 390 and 1280; a typed child kept across 759 → 760 → 759 and when a sibling before it comes or goes), and the
`Layout/Columns/Tests` story, which measures the painted boxes below and above
the threshold on both Storybooks.
