# SettingToggle

## Purpose

A setting that is **one switch and nothing else**. There is no edit state:
flipping the switch is the edit, and it saves at once. Part of the
`layout/SettingCard` family.

## Usage

```tsx
import { SettingToggle } from '@12-apps/ui/layout/SettingCard';

<SettingToggle
  copy={copy}                       // SettingSwitchCopy — saving + saveFailed
  title="Two-step sign-in"
  summary="Ask for a code on a new device."
  checked={settings.twoStep}
  onChange={(next) => api.setTwoStep(next)}   // may return a promise
/>
```

## Props

| prop | type | default | effect |
|---|---|---|---|
| `copy` | `SettingSwitchCopy` | **required** | The "saving" announcement and the fallback error. No shipped default. |
| `title` | `string` | **required** | The switch's `<label>` — its accessible name. |
| `checked` | `boolean` | **required** | The persisted value. |
| `onChange` | `(checked: boolean) => void \| Promise<unknown>` | **required** | Persist a flip. See below. |
| `titleAction` | `ReactNode` | — | A separate action after the switch label. With this action the full summary is shown inline. |
| `summary` | `ReactNode` | — | Explanation under the title; the switch is `aria-describedby` it. Two lines at most — while it is cut, an [i] beside the title shows the rest. The whole text stays in the DOM, so the description a screen reader hears is complete. |
| `variant` | `'card' \| 'row'` | `'card'` | `row` drops the surface — for a dependent row inside a [`SettingGroup`](./SettingGroup.md). |
| `disabled` | `boolean` | `false` | Disables the switch, and the row's tap with it. Also disabled inside a `SettingGroup` whose main switch is off. |
| `accessibilityHint` | `string` | — | iOS and Android only: read with the switch, after the summary and a save error. A `Tooltip` around the setting puts its title here. Does nothing on the web. |
| `color` | `ColorValue` | `'primary'` | The switch's colour while on. Name another house colour (`success`, `neutral`, …) where the brand's primary would say something else on a settings screen — a red primary reads as "danger". |
| `formatError` | `(error: unknown) => string \| undefined` | — | The sentence for a rejected save; `undefined` falls back to `copy.saveFailed`. |
| `icon`, `dataTestId`, `className`, `sx` | | | As on `SettingCard`. Parts: `-switch`, `-title`, `-summary`, `-saving`, `-error`. |

## Saving

- The switch shows the new value **at once** and holds it while the promise is
  pending, with a spinner beside it, `aria-busy` on the input, and
  `copy.saving` in a polite live region.
- **Resolved:** the switch hands back to `checked`, which the host has updated.
- **Rejected:** the switch returns to `checked` (the value actually saved) and
  the error appears under it in a `role="alert"` line the switch is described
  by.
- A flip while a save is pending is **ignored**, not queued: two racing writes
  of a boolean have no right answer.
- The switch is never `disabled` while saving, so keyboard focus stays on it.

## The row is the tap target

A tap anywhere on the card (or on a `row`) flips the switch: the title, the
summary, the empty space beside them. The tap runs the switch's own flip —
the handler its input calls — so it is ignored while disabled, inside an
inactive group, or while a save is pending (the pointer cursor is shown only
while a tap can flip it). Focus then moves to the switch,
as after a tap on its label, without the keyboard focus ring; the next Tab
goes on from the switch.

No second click is dispatched, so an ancestor — a router link, an analytics
listener — receives the one click the person made, and a link that prevents
its default does not stop the flip.

A tap the row leaves alone:

- on a control inside it, which answers its own tap: the label and the input,
  every native control (`a[href]`, `button`, `input`, `select`, `textarea`,
  `summary`), editable text, any ARIA widget role (`button`, `link`,
  `menuitem`, `menuitemradio`, `menuitemcheckbox`, `option`, `tab`,
  `checkbox`, `radio`, `switch`, `combobox`, `slider`, `spinbutton`,
  `textbox`, `searchbox`, `treeitem`, `gridcell`), and **anything with a
  `tabindex`, `-1` included** — a roving-tabindex widget keeps all but one of
  its items at `-1`. Only controls INSIDE the row count: a toggle inside a
  focusable wrapper still flips;
- one that bubbled through a portal (a menu's backdrop is outside the row);
- the end of a drag-select over the row's words, wherever the drag started, so
  the summary can be copied. What counts is what the press did: one that
  travelled more than 8 px and left the row's words selected (or a click with
  no press on the row that finds them selected) is a selection. A press that
  stays put is a tap, even on a word that is still selected.

A double-click on the words selects a word, flips once and leaves focus on the
switch: its second click only moves focus back, so it does not undo the first.
The next single tap, on that selected word or anywhere else on the row, flips
again. Two quick clicks that select nothing (on empty space) flip twice, as two
clicks on the label do.

## The switch's look

The same look is drawn by `SettingGroup`'s main switch, which shares this
block. On top of [`Switch`](../../form/Switch/Switch.md)'s own (FUT-6181):

- **Resting track:** the measured control boundary, resolved against BOTH
  grounds the switch is drawn on — `background.paper` (a `card`) and
  `background.default` (a `row` has no surface, so it sits on the page) — at
  3:1 or more against each, in both modes. On the stock themes the page is the
  paper and the tone is unchanged (3.15:1 light, 3.07:1 dark, against 2.12:1
  and 2.67:1 before 6.128.0). On a tinted page under stock paper
  (`#fdf8f2` / `#5e1113`) it is `#8f8f8f` (3.06:1 on the page, 3.23:1 on white)
  and `#797979` (3.08:1 on the page, 4.30:1 on `#121212`), where a paper-only
  tone measured 2.98:1 and 2.20:1. Both variants take the one tone. A `row`
  on a third ground (a tinted panel that is neither) is not guaranteed 3:1
  there. The checked track stays the `color`'s `main`.
- **Keyboard focus:** a 2 px `text.primary` ring round the track, 2 px out, on
  `:focus-visible` only (16:1 light, 18:1 dark against the card).
- **Hit box:** the hidden input covers the track and nothing past it, so a tap
  just outside the card never flips the setting.

## Accessibility

- `role="switch"` on the input, named by the title, described by the summary
  (and the error, when there is one). It is the only control: the row gets no
  role and no tab stop, so a keyboard and a screen reader meet one switch.
- The whole title is a `<label for>` the switch; a tap on the rest of the row
  flips it too and moves focus to it (above).

## Best practices

- Use it only when the setting is **exactly** one boolean. Anything with a
  value to type or pick is a [`SettingCard`](./SettingCard.md).
- Several switches about one subject belong in a
  [`SettingGroup`](./SettingGroup.md) with `variant="row"`.
