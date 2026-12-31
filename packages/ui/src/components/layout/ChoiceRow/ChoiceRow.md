# ChoiceRow

The options of one question, on both renderers (ADR 0190).

Two options are two equal columns when both fit the row on one line, otherwise
both stack, each across the whole row. Never one row broken into two ragged
lines, never a sideways scroll. The row's OWN space decides, never the
window's, so a narrow pane on a computer stacks the way a phone does. Three or
more always stack, unless `oneLineWhenAllFit` gives them the rule of two.

```tsx
import { ChoiceRow } from '@12-apps/ui/layout/ChoiceRow';
import { Button } from '@12-apps/ui/form/Button';

<ChoiceRow label="Quando cobrar?" maxWidth={900}>
  <Button onClick={now}>Cobrar agora</Button>
  <Button variant="outline" onClick={later}>Cobrar depois</Button>
</ChoiceRow>

<ChoiceRow label="Como pagar?" oneLineWhenAllFit>
  <Button>Crédito</Button>
  <Button>Débito</Button>
  <Button>Pix</Button>
</ChoiceRow>
```

| options | layout |
|---|---|
| none | nothing is rendered; `null` and `false` are not options |
| one | the whole row, up to half of `maxWidth` |
| two | equal columns when the widest one, twice, and the gap fit the row; otherwise stacked. Native needs up to 3px to spare ([why](./NATIVE-NOTES.md)). Up to `maxWidth` |
| three or more | always stacked, the whole row, `maxWidth` ignored |
| two or more, `mainFirst` | one line while the labels fit it together: the main option, given first, is drawn last and takes the rest, the others are as wide as their labels, in reverse; otherwise all stacked, the main one on top. Up to `maxWidth` |
| three or more, `oneLineWhenAllFit` | one line of equal columns when the widest one, once for each option, and the gaps fit the row; otherwise all stacked, never some on the line and the rest below. Native needs up to 1px to spare for each option and 1px more. Up to `maxWidth` |

## Props

| prop | type | default | notes |
|---|---|---|---|
| `children` | `ReactNode` | — | the options in order, a `Button` or a `RowButton` each; a Fragment's children count one by one |
| `label` | `string` | — | names the group (the question) for assistive technology; without it there is no group role |
| `oneLineWhenAllFit` | `boolean` | `false` | three or more options share one line, in equal columns, while every one of them fits; all stack otherwise. One or two are the same with or without it |
| `mainFirst` | `boolean` | `false` | the first option is the main one ([below](#one-main-option)); wins over `oneLineWhenAllFit` |
| `maxWidth` | `number` | — | cap of a row of two, in px, and of a longer one under `oneLineWhenAllFit` or `mainFirst`; one option stops at half of it |
| `gap` | `number` | `1` | between columns and between rows, in spacing units |
| `dataTestId` | `string` | — | on the group |
| `data-*` | — | — | on the group too (`data-choices={2}`) |

An option needs no `fullWidth`: it fills its column, or the row when stacked.
A label longer than the whole row wraps inside its stacked button. To start
the labels at the left of a list of options, give each `Button`
`labelAlign="start"`.

The row takes the width its parent gives it. Under a parent sized by its
content (a centred box with no `width`) there is no row to fit into: give that
parent a width.

## One main option

`mainFirst` is for one thing to do and a lesser one beside it, not a question
between equals. Give the main option first:

```tsx
<ChoiceRow mainFirst gap={1}>
  <Button>Save and send</Button>
  <Button variant="outline">Save draft</Button>
</ChoiceRow>
```

On one line the lesser option hugs its label and the main one, at the end,
takes the rest, so the pair stays on a line that two equal columns would not
fit. Stacked, the main one is on top. The options are drawn in the order seen,
so Tab follows it. `data-layout` on the group is `line` or `stack`. Until it is
measured the web stacks; the web also measures again when an option's own
size changes, as when the reader's text grows.

## How each renderer decides

Each option is in the tree once and stays mounted when the layout changes.

- **Web**: a CSS grid whose items are the options themselves. In a layout
  effect of every render the row's columns become `max-content` for one read,
  so the browser says what each option needs on one line, with its icon,
  padding and border; the first paint is already right. It measures again when
  the row is resized, when an option changes its own text and when a font
  finishes loading. There is no copy of an option.
- **Native**: the row learns its width from `onLayout`. Yoga has no
  `max-content`, so each `Button` or `RowButton` in a row that can be a line draws a
  hidden copy of its content, whose layout is its one-line width. The copy has
  no test id, id, ref or handler, takes no room and no press, and a screen
  reader does not see it. Until all the widths are known the options hold their
  place, transparent. See [NATIVE-NOTES.md](./NATIVE-NOTES.md).
- **Nothing to measure** (a server render, jsdom): two options are side by
  side, and three or more under `oneLineWhenAllFit` are stacked, where no label
  is cut, until the page runs and measures them before its next paint. On
  native both are side by side and transparent, and a row that ends stacked
  grows once it is measured and moves what is below it down. A server-rendered row that then
  becomes one line gets shorter, and what is below it moves up; the more
  options, the longer the move. It does not happen when the row stays stacked,
  nor when it is first drawn in the browser. On a page rendered by a server,
  put such a row at the end, or where a move does not matter.

Tests: `__tests__/ChoiceRow.test.tsx` and `ChoiceRow.native.test.tsx` (one,
two, three, none, with supplied measurements), the two
`ChoiceRow.one-line` files (`oneLineWhenAllFit`), and `Layout/ChoiceRow/Tests`,
which reads the painted boxes on both Storybooks: fits, does not fit, resize,
changed label, a label longer than the row.
