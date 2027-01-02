# Button Component

## Overview

The Button component is a versatile and highly customizable interactive element that provides clickable functionality with extensive visual styling options. It supports multiple variants, colors, sizes, and special effects while maintaining full accessibility compliance.

## Features

- **Multiple Variants**: solid, outline, ghost, text, glass, gradient
- **Color Themes**: primary, secondary, success, warning, info, danger, neutral
- **Size Options**: xs, sm, md, lg, xl
- **Special Effects**: glow, pulse animations
- **Loading States**: Built-in loading spinner over the label, which stays as the button's accessible name
- **Icon Support**: Leading icons with automatic loading state handling
- **Renders As Anything**: `component` swaps the element, carrying that
  component's own props through the types (a router link, an `<a>`, a label)
- **Accessibility**: Native `<button>` semantics, keyboard navigation; a loading button keeps its name and sets `aria-busy`
- **Responsive Design**: Adapts to different screen sizes

## Usage

```tsx
import { Button } from '@procurement/ui';

// Basic usage
<Button onClick={handleClick}>Click Me</Button>

// With variant and color
<Button variant="outline" color="secondary">
  Secondary Action
</Button>

// With icon and loading state
<Button icon={<SaveIcon />} loading={isLoading}>
  Save Changes
</Button>

// With special effects
<Button variant="gradient" glow pulse>
  Special Button
</Button>

// As a navigation, painted as a button
<Button component={Link} to="/orders/42">
  Track my order
</Button>

// Or a plain anchor, when there is no router in the tree
<Button href="/orders/42">Track my order</Button>
```

## Props

| Prop         | Type                                                                                         | Default     | Description                               |
| ------------ | -------------------------------------------------------------------------------------------- | ----------- | ----------------------------------------- |
| `variant`    | `'solid' \| 'outline' \| 'ghost' \| 'text' \| 'glass' \| 'gradient'`                | `'solid'`   | Visual style variant                      |
| `color`      | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'info' \| 'danger' \| 'neutral'`      | `'primary'` | Color theme                               |
| `size`       | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'`                                        | `'md'`      | Button size                               |
| `loading`    | `boolean`                                                                     | `false`     | Shows loading spinner over the label, sets `aria-busy` and `aria-disabled`, looks disabled and ignores a press, but is never natively `disabled`: it keeps keyboard focus and draws a focus ring (FUT-5466). Wins over `disabled` while set. On an iOS or Android device a loading button is `disabled` |
| `loadingLabel` | `string`                                                                    | its own text | React Native only: the busy spinner's accessible name; an icon alone falls back to the English `loading` |
| `disabled`   | `boolean`                                                                     | `false`     | Disables button interaction. The label reads inside the theme's `contrast.disabledLabel` range on the ground it stands on |
| `progress`   | `{ fraction: number \| null; label: string }`                                | -           | The button becomes the bar of what it waits for: it fills left to right behind `label` (`fraction` 0–1; `null` shows a spinner instead), is `aria-busy` and `aria-disabled` but stays focusable, and a press does nothing — not `onClick`, not a form submit. Never `disabled` in a browser, whatever `disabled` / `loading` say; on an iOS or Android device it is. See [Progress and holds](#progress-and-holds). |
| `icon`       | `ReactNode`                                                                   | -           | Icon element to display before text       |
| `glow`       | `boolean`                                                                     | `false`     | Adds glow visual effect                   |
| `pulse`      | `boolean`                                                                     | `false`     | Adds pulse animation effect               |
| `ripple`     | `boolean`                                                                     | `true`      | Enables/disables ripple effect on click (web only; a native press shows the pressed paint) |
| `active`     | `boolean`                                                                     | `false`     | Indicates active state (used with text) |
| `ground`     | `softGround('soft-success' \| 'soft-warning' \| 'soft-danger' \| 'soft-info')`, `paperGround({ wash? })` | -           | The soft ground the button is drawn on (a `Box bg` of the same name). An `outline`, `text`, `ghost` or `glass` button then holds its label at 4.5:1 and an outline's edge at 3:1 on that ground, at rest, under the pointer, pressed and with `glow` (`pulse` is not measured), and its focus ring's halo is the ground. `solid` and `gradient` ignore it. `softGround` comes from `@12-apps/ui/button-extras`. See [On a soft ground](#on-a-soft-ground). Or `paperGround()`: an `outline` button that brings its own paper. See [On its own paper](#on-its-own-paper) |
| `keepFocus`  | `boolean`                                                                     | `false`     | A press leaves the keyboard focus where it was (web: the `mousedown` default is cancelled). The click still fires; Tab and Enter still reach the button. Does nothing on React Native. See [Keeping the focus where it is](#keeping-the-focus-where-it-is) |
| `underline`  | `boolean`                                                                     | `false`     | Underlines the label in the button's own type (weight, letter-spacing, line-height, ink), so a text action stays a plain string. Kept on hover; greys with `disabled`; under the spinner while `loading`. Both renderers. See [Underlined label](#underlined-label) |
| `weight`     | `'medium' \| 'bold'`                                                          | `'medium'`  | The label's weight: 500, or the theme's bold (`typography.fontWeightBold`, 700). Both renderers |
| `shape`      | `'pill'`                                                                      | -           | Fully round ends, whatever the field radius; the progress fill, pulse and focus ring follow. Both renderers |
| `borderStyle` | `'solid' \| 'dashed'`                                                        | `'solid'`   | The border line, as `Box`'s `borderStyle`: `dashed` for an "add another" action. Shows where the variant draws a border (`outline`, `glass`), hovered, held, disabled and loading too. Both renderers |
| `borderColor` | `'divider'`                                                                  | -           | The colour the border rests in, as `Box`'s `borderColor`: `divider` is as quiet as the rules around it, where a neutral `outline` rests on the stronger field border. Shows where the variant draws a border (`outline`, `glass`); hovered, pressed, disabled and loading keep the variant's. Both renderers |
| `minTapHeight` | `number \| px(N)`                                                           | -           | A floor under the height in design px (`40` keeps a 40px touch target under a compact density). The web writes `max(<size's height>, <px through the type scale>)`, native `Math.max`, so it never lowers a taller size. `'px(40)'` is exactly 40px in the place of the size's height, and the least width of an icon-only button. See [A label size, a side padding and an exact px](#a-label-size-a-side-padding-and-an-exact-px) |
| `inline`     | `boolean`                                                                     | `false`     | A text action inside a sentence: the sentence's type (`font: inherit`) on its baseline, no padding, no minimum width. Under `md` or on a coarse pointer it takes its own 40px line, as wide as its label; native always does. See [Inline action](#inline-action) |
| `minTapWidth` | `number \| px(N)` | - | The least width of an `inline` button on its own 40px line (under `md`, on a coarse pointer, always on native), in design px or exactly (`'px(40)'`): `40` keeps a whole touch target under a very short label. Beside a mouse, with a wider label and on a button that is not `inline`, nothing changes. Both renderers. See [Inline action](#inline-action) |
| `labelAlign` | `'start' \| 'center'`                                                       | `'center'`  | Where the icon and the label sit in a button wider than they are. See [Label at the start](#label-at-the-start) |
| `wrapLabel` | `boolean` | `false` | A label that does not fit breaks onto more lines inside the button. The web label already wraps; on native it is otherwise one line with an ellipsis. Needs a capped width (`fullWidth`, a `maxWidth`, a parent's width) |
| `tapSize` | `number \| px(N)` | - | The button as a square of that many design px (`44`; `'px(44)'` is exactly 44px at any text size and density), with no padding and no minimum width, its label or icon centred: a stepper's "+", an icon whose square is not the size's own. Wins over `minTapHeight`, `fullWidth` and `dense`; ignored on an `inline` button. Web: through the type scale; native: the number. See [Square, dense and one-line](#square-dense-and-one-line) |
| `labelSize` | a `Text` size | the size's own | The label's size (`13` design px, `'sm'`), with the button's line height; the box and the icon stay the size's. Under `below`'s width its `labelSize` wins. Nothing on an `inline` button. Both renderers |
| `paddingX` | `number \| px(N)` | the size's own | The inline padding on both sides, in design px (`8`, through the type scale) or exactly (`'px(8)'`). Wins over `dense`; `tapSize` wins over it; `below.dense` wins under its width. Nothing on an `inline` button. Both renderers |
| `paddingY` | `number \| px(N)` | none | The padding above and below the label, in design px or exactly (`'px(6)'`). The size's height stays the floor, so it shows once the label outgrows it (two lines, text at 200%). Beside `paddingX` and `dense`; nothing with `tapSize` nor on an `inline` button. Both renderers |
| `dense` | `boolean` | `false` | The size's inline padding one step down: 4 / 8 / 12 / 16 / 20px for `xs` to `xl` (`sm` draws 8 where it draws 12). Height, type and minimum width stay the size's. Nothing on an icon-only or `inline` button, nor with `tapSize`. Both renderers |
| `equalPart` | `boolean` | `false` | One of several equal parts of a grid: it fills its track, may be narrower than its label and has no side padding, so seven days fit a phone's row. Wins over `paddingX` and `dense`; nothing with `tapSize` or on an `inline` button. The height stays the size's. Both renderers |
| `below` | `{ width, container?, dense?, iconSize?, labelSize? }` | - | What the button changes while a container is narrower than `width` design px (strictly): `dense`, the icon slot's `iconSize` (`'xs'` is 16px) and the label's `labelSize` (a `Text` size, `12`). `container` names a `Box container`; unset asks the nearest one. No container: no change. See [Below a container width](#below-a-container-width). |
| `noWrap` | `boolean \| oneLine` | `false` | The label stays on one line (web: `white-space: nowrap`). With the value `oneLine` of `@12-apps/ui/button-extras`, a label in a button too narrow for it first uses the side padding, then ends in an ellipsis; the icon and the spinner keep their size. Only a label that is all text. Native: nothing to add, a label is already so there. Wins over `wrapLabel` on both renderers |
| `fullWidth`  | `boolean`                                                                     | `false`     | Fills the container's width (web: MUI `fullWidth`; native: stretches in a column; as a direct child of a row `Box` or `Stack` it also takes the room its siblings leave, and two share it; not an `inline` one). Native keeps the label's width in a row where a sibling has `flex` or `grow` or is anything but `Box`, `Stack`, `Text`, `Button` or React Native's `View`, `Text`, `Image`, `Pressable` and `TextInput`, in a row holding a generator, a `Set` or a context, where the button has its own `width`, and in a row drawn by anything else (a bare `View`) |
| `flex` | `number` | - | The button's share of its row's free room, as a `Box`'s `flex`: with `1` it takes what its neighbours leave and squeezes none of them, where `fullWidth` asks for the whole row |
| `dataTestId` | `string`                                                                      | -           | Test ID for testing purposes              |
| `onClick`    | `(event: MouseEvent) => void`                                                 | -           | Click event handler                       |
| `onFocus`    | `(event: FocusEvent) => void`                                                 | -           | Focus event handler                       |
| `onBlur`     | `(event: FocusEvent) => void`                                                 | -           | Blur event handler                        |
| `children`   | `ReactNode`                                                                   | -           | Button content                            |
| `className`  | `string`                                                                      | -           | Additional CSS classes                    |
| `component`  | `ElementType`                                                                 | `'button'`  | Render as this element/component instead  |
| `href`       | `string`                                                                      | -           | Renders an `<a>` (MUI's own behaviour)    |

## Progress and holds

`progress` is for a button that must wait on something the person can see
running — a photo uploading before Publish can act:

```tsx
<Button
  type="button"
  onClick={publish}
  progress={uploading ? { fraction: upload.fraction, label: 'Sending photo · ~5 s' } : undefined}
>
  Publish
</Button>
```

A `type="submit"` button is also HELD while its form is busy
([`FormHold`](../FormHold/FormHold.md)): until the hold is released it is
`aria-disabled` but focusable, drawn with the theme's disabled tokens (its
label kept at 3:1), and a click or Enter does nothing. Both a held submit and a
button with `progress` draw a two-tone `:focus-visible` ring (ink ring, page
halo), since MUI gives them only a ripple. Any other button is not held, so navigation stays live; a host
control opts in by reading `useFormBusy()`.

## Host-facing selectors

Every Button carries `data-variant` with the variant it was given (`solid`,
`outline`, `ghost`, `text`, `glass`, `gradient`; `solid` when none is set). It
exists because `ghost` renders as MUI's `contained` and `gradient`, `glass` and
`solid` share classes too, so the DOM class names cannot tell them apart:

```css
.my-panel button[data-variant='ghost'] { /* correct a ghost button's ink here */ }
```

A `data-variant` you pass yourself wins over the mark. The attribute is stable
API: it is never renamed or dropped without a major.

## Keeping the focus where it is

A scale station's card reader "types" into whichever field has the focus, so a
touch on Tarar or Pesar must not take the focus from that field. `keepFocus`
says so:

```tsx
<Input label="Cartão" />
<Button keepFocus onClick={tare}>Tarar</Button>
```

On the web the button cancels its `mousedown`'s default — the step that moves
focus onto it — so the field keeps the caret. Nothing else changes: `onClick`
fires, the ripple draws, a caller's own `onMouseDown` still runs, and the
keyboard still reaches the button with Tab and presses it with Enter or Space.
On React Native the prop does nothing: a press on a device does not take the
focus from a text input (`NATIVE-NOTES.md`). Story: `Form/Button/Tests` ›
"keepFocus leaves the focus in the field".

## On a soft ground

A button reads its inks against the paper. On a soft signal ground (`Box
bg="soft-success"`, a card that says "free", "late", "refused") the same inks
fall short: an outline `primary` label measures 4.34:1 on the light soft
success, a `warning` or `neutral` edge under 3:1, and the hover wash lowers
both again. `ground` takes the ground's value, and the button holds its own inks
on it:

```tsx
import { softGround } from '@12-apps/ui/button-extras';

<Box bg="soft-success" p={2} radius="md" direction="row" gap={1}>
  <Button variant="outline" ground={softGround('soft-success')}>Atendido</Button>
  <Button variant="text" ground={softGround('soft-success')}>Detalhes</Button>
</Box>
```

- The label makes 4.5:1 on the ground, on the hover wash and under a press; an
  outline's edge makes 3:1 on the same three. Each is held a little over its
  floor, because the browser rounds a wash its own way. An ink that already
  holds is not changed, and each one moves only toward the theme's own black or
  white, by the least that passes: no colour is added.
- The web's press is one more wash of the button's colour, where a button with
  no `ground` draws a ring inside its edge.
- `glow` brightens less where its full filter would take the label or the edge
  under its floor. `pulse` draws its own light and is not measured.
- The hover is drawn only where a pointer hovers (`@media (hover: hover)`), so a
  touch screen keeps the rest look after a tap.
- The keyboard focus is the 2px ring with a halo of the ground, in place of the
  pulsing ripple, on a `glass` button too.
- `solid` and `gradient` paint their own ground and ignore the prop. With no
  `ground` nothing changes. A disabled button keeps
  its fill and calculates its label for that ground, inside the theme's
  `contrast.disabledLabel` range (2.8 to 3.2 unless the theme says otherwise).
- The ground is the theme's (`softSignal`, a host's `uiSoftSignal` included). A
  ground that is not an opaque hex, `rgb()` or `hsl()` colour (a CSS variable,
  `color-mix()`) cannot be measured: the button then keeps the colours it has
  with no `ground`, and says so in the console in development.

`softGround` takes the name of the `Box` ground, so the two are written the same.
It is a value from its own sub-path because an app that uses neither `softGround`
nor `oneLine` then ships none of their code; the bare name is a type error. The
path is the same on React Native.
Measured in `Button.ground.contrast.test.ts` (web) and
`Button.ground.native.test.tsx`. Story: `Form/Button` › "On Soft Ground".

## On its own paper

A secondary act beside a filled one can be drawn as its inverse: the theme's
paper as the fill, the button's colour as the label and the edge. It reads the
same on any ground (a tinted card, a photo, a coloured band), because the
ground under the label is always the paper:

```tsx
import { paperGround } from '@12-apps/ui/button-extras';

<Button variant="outline" ground={paperGround()}>Reabrir</Button>
<Button variant="outline" ground={paperGround({ wash: 0.08 })}>Recibo</Button>
```

- Under the pointer the paper stays and `wash` of the button's colour is laid
  over it, where a plain outline shows the ground through its wash. `wash` goes
  from 0 to 0.1, the default: the label is held at 4.5:1 under that much, so a
  larger number draws 0.1. A mouse press keeps that hover and adds the
  outline's own ring; a disabled button keeps the paper.
- The label and the edge are the outline's own, at rest and hovered.
- Only `outline` reads it: it is the variant with an edge to bound the fill.
- On React Native the press lays the wash, as one opaque colour.

`Button.paper.test.tsx`, `Button.paper.native.test.tsx`. Story: `Form/Button/Paper`.

## Underlined label

A text action such as "Desfazer" reads as a link-like action when it is
underlined. `underline` draws that line and changes nothing else about the
label:

```tsx
<Button variant="text" underline onClick={undo}>Desfazer</Button>
```

The label stays a plain string, so it is still the button's accessible name,
and it keeps the button's own type — the same weight, letter-spacing,
line-height and ink as the same button without the prop. Wrapping the label in
`<Text underline>` instead sets it in Text's type (on the web 0.15px letter-
spacing and a 24px line against the button's 0.457px and 28px) and needs its
own ink.

- **Web:** `text-decoration: underline` on the button root, restated for
  `:hover`, `:focus-visible` and `:active` because MUI's root writes
  `&:hover { text-decoration: none }`.
- **React Native:** `textDecorationLine: 'underline'` on the label `Text`.
- **Disabled:** the line is drawn in the label's ink, so it greys with it.
- **Loading:** the spinner stands over the transparent label, as on any button.

Stories: `Form/Button` › "Underline"; `Form/Button/Tests` › "underline keeps the
label type".

## Inline action

A text action that belongs to a sentence ("Loja 123 · Copiar endereço de
integração") sits in the sentence's own type with `inline`:

```tsx
<Text variant="caption" color="secondary">
  {meta}
  <Box component="span" below={{ phoneOrTouch: true, hidden: true }}> · </Box>
  <Button variant="text" size="sm" inline underline onClick={copy}>Copiar endereço de integração</Button>
</Text>
```

- **Web, `md` and up with a fine pointer:** `font: inherit`, `padding: 0`,
  `min-width: 0`, `vertical-align: baseline`, in place of the size's own
  padding and height, so the line keeps its height.
- **Web, under `md` or on a coarse pointer:** its own line, `display: flex`,
  `width: fit-content`, `min-height` 40px (docs RESPONSIVE §4.2). The
  separator before it leaves on the same rule (`Box` `below`
  `{ phoneOrTouch: true, hidden: true }`); both read `phoneOrTouchQuery`.
- **React Native:** always a touch screen: its own 40px line, as wide as its
  label (`alignSelf: 'flex-start'`), no horizontal padding.
- **A label that can be very short** (a place's name): `minTapWidth={40}` keeps
  that own line at least 40px wide, the label centred in it. The line beside a
  mouse and a label already that wide draw as without it.

Stories: `Form/Button` › "Inline", "Inline Tap Width".

## Square, dense and one-line

Three props for a button in a tight row, so no call site reaches for `sx` or
`style` (FUT-9132):

```tsx
import { oneLine } from '@12-apps/ui/button-extras';

<Button variant="outline" size="sm" tapSize={44} aria-label="Aumentar">+</Button>
<Button variant="text" size="sm" dense minTapHeight={40}>Relatar problema</Button>
<Box shrink={0}>
  <Button variant="outline" size="sm" noWrap={oneLine} minTapHeight={40}>Trocar de faixa</Button>
</Box>
```

- **`tapSize`:** a square of that many design px: no padding, no minimum
  width, no height floor, so it wins over `minTapHeight`, `fullWidth` and
  `dense`. A text label or an icon is centred in it. An icon-only button is
  already square at its size's field height (32, 40, 40, 48, 56): `tapSize` is
  for another square, or for a text label. `CardKebab`'s `tapSize` is this
  prop; its web glyph is the `sm` size's own 14px, as on the plain kebab and
  on native (it was 13px while the kebab drew its own square; the box is
  unchanged). An `inline` button ignores it.
- **`dense`:** the size's inline padding one step down (`BUTTON_DENSE_PADDING`
  in `Button.metrics.ts`, read by both renderers). The height does not change:
  pair it with `minTapHeight` for a touch target.
- **`equalPart`:** one cell of a `Box columns={n}`: the track's whole width, no
  minimum width and no side padding. Keep the labels short: with no padding a
  long one reaches the edge.
- **`noWrap`:** the web label breaks when its button is squeezed; with
  `noWrap` it stays on one line, painted past the edge of a button narrower
  than it. `noWrap={oneLine}` ends it in an ellipsis instead, while the icon and
  the spinner keep their size (a value from `@12-apps/ui/button-extras`, as
  `softGround` is and for the same reason). The ellipsis is the last resort: an over-long
  label first reaches into the side padding, up to 2.5px (at 100% text) from
  the button's edge (only the end's padding with `labelAlign="start"`). A label
  that fits does not move, except that beside an icon a centred text label sits
  on the baseline of the row it is in. The
  button needs a capped width to cut its label: a row, `fullWidth`, a
  `maxWidth`. In a `Box shrink={0}` the row does not squeeze it,
  so it keeps its label's width. Only a label that is all text is treated so:
  one that holds an element or a component is drawn as given, with no ellipsis
  (`<Text truncate>` cuts itself). Native labels are one line already, cut at
  the padding; `noWrap` there only wins over `wrapLabel`.

Stories: `Form/Button` › "Shape".

## A label size, a side padding and an exact px

`labelSize`, `paddingX` and `paddingY` size a label and the room around it
without `sx`, and `minTapHeight`, `tapSize` and both paddings take `Box`'s
`'px(N)'`:

```tsx
<Button variant="text" size="sm" labelSize={13} paddingX="px(8)" minTapHeight="px(40)">Remover</Button>
<Button variant="text" size="sm" tapSize="px(40)" aria-label="Mais ações">⋮</Button>
```

- **A plain number** is a design length: the web writes it through the type
  scale, so it follows the density and the reader's text size.
- **`'px(N)'`** is that very number: neither density nor text size moves it.
  As a `minTapHeight` it REPLACES the size's height as the floor, so
  `'px(40)'` under a comfortable `md` (44px) is 40px. It is still a floor: a
  label taller than it grows the button. As a `tapSize` it is the whole square,
  and a label larger than it overflows.
- `labelSize` takes no `px(N)`: a label always follows the reader's text size.

Stories: `Form/Button` › "LabelPaddingAndPx".

## Below a container width

A button in a card that gets narrow (a table card in a grid of many) takes
less room under a width of the CARD, not of the window (FUT-9156):

```tsx
<Box container="mesa-card">
  <Button size="sm" below={{ width: 148, container: 'mesa-card', dense: true, iconSize: 'xs', labelSize: 12 }}>
    Fechar conta
  </Button>
</Box>
```

- **`width`, `container`:** the same line `Box below` draws: strictly under
  `width` design px of the `Box container` it names, or of the nearest
  container when it names none. Outside any container nothing changes.
- **`dense`:** the `dense` padding under the width only. It does nothing where
  `dense` does nothing (an icon-only, `inline` or `tapSize` button), and
  `dense: false` does not switch off a `dense` the button already has.
- **`labelSize`:** the label's size, a `Text` size (`12`, `'xs'`). The label
  keeps the button's own line height ratio, and the button its height.
- **`iconSize`:** the size of the svg in the icon slot (`xs` 16, `sm` 20, `md`
  24, `lg` 32, `xl` 40). It moves an svg sized in em (an MUI `SvgIcon`, this
  package's `Icon`), not one with a fixed `width` and `height`: size that one
  at its call site. The slot itself stays pinned at 20px.
- **Web:** one `@container` rule, so the browser switches it with no script.
- **React Native:** the button reads the measured width of the `Box container`
  around it, and is not dense until that box is laid out. `iconSize` is
  accepted and changes nothing: the icon node sizes itself.
- 12px is the smallest label the consumer's narrow card ships today: do not go
  under it.

Stories: `Form/Button` › "BelowContainer".

## Label at the start

A full-width button, or an option of a stacked `ChoiceRow`, centres its label.
`labelAlign="start"` puts the icon and the label together at the start instead,
for options read as a list:

```tsx
<Button fullWidth variant="outline" labelAlign="start" icon={<Icon name="Check" />}>Cobrar agora</Button>
```

Every line of a wrapped label aligns the same way, and the place holds while
loading. The web writes `justify-content: flex-start` and `text-align: start`
on the button, native the same on the `Pressable` and its label `Text`.
Without the prop nothing is written.

Story: `Form/Button` › "Label Align".

## Keyboard focus ring

A `solid`, `gradient`, `outline`, `text` or `ghost` button, reached with the keyboard
(`:focus-visible`, never a mouse click), draws the same two-tone ring a held
button does: an ink ring 2 px out, in a halo of the page surface, so it reads on
any background and brand colour, with or without `ripple`. It is the default;
there is no prop to ask for it or to turn it off.

A `solid` button draws it INSTEAD of MUI's focus pulsate (FUT-6374). The
pulsate is painted in the label's own colour over the fill, so it washed the
fill toward the label: a white 20 px label on rgb(212, 43, 31) fell from 5.04:1
to 3.26:1 (3.69:1 at the pulsate's faintest), under the 4.5:1 a label needs. A
solid button therefore never pulsates on focus; its press ripple is unchanged.
A `gradient` button had the same fault (about 4.1:1 down to 2.74:1) and is
treated the same way. So are `outline`, `text` and `ghost`: the pulsate washed
the ground under their label (a dark theme's outline label fell to 3.92:1).
`glass` is the only variant that pulsates, and it draws no ring unless it is
told its `ground`. On React Native the button draws no
focus indicator of its own, and nothing changes there.

Stories: `Form/Button` › "Interactive States" (the "Focus" row);
`Form/Button/Tests` › "A focused solid button rings, with no pulsate" and
"Focused outline, text and ghost buttons ring, with no pulsate".

## Press ripple and focus pulsate

The press ripple and the focus pulsate (drawn by `glass` alone: every other
variant rings instead) paint ABOVE the button's own surface and BELOW its
label, icons and spinner, in every variant, colour and mode. The button is its
own stacking context (`isolation: isolate`) and MUI's `.MuiTouchRipple-root`
sits at `z-index: -1`. The DOM is MUI's own: no wrapper around the label and no
`z-index` on the content, so full-width and `flex: 1` children, ellipsis and
overlays behave as before. Truncate the label (a child), not the button root.

A `pulse` button is the exception: its ring (`::after`, `z-index: -1`) is meant
to paint behind the fill, which a stacking context would reverse, so it keeps
MUI's ripple layer and, on a `solid` or `gradient` button, MUI's ripple colour.

A button that paints its own fill (`solid`, `gradient`) also tints its PRESS
ripple against the label: in the absolute on the fill's side of the ink (black
under a light label, white under a dark one), so holding it down never moves the
fill toward the ink. The focus pulsate, where it is drawn, keeps `currentColor`,
and opacity and timing are MUI's.

`outline`, `text`, `ghost` and `glass` sit on whatever the host paints, which
the button cannot read, so a press lays nothing under their label (FUT-8231):
the button wears its rest fill and ink while it is held (or the ones your `sx`
gives it, which a press never replaces), and the press is a 2px
ring inside its edge, in the label's ink. An `inline` button, or one with a
`paddingX` under 4, has no room for a ring beside its label and draws a 2px line
along its bottom edge instead. The label then reads exactly as it does
at rest, on any ground, and the ring stands out as much as the label. React Native draws the same ring, and the pressed wash on
an Android older than 10, which paints no inset shadow. A
button told its `ground` shows a wash instead, which its label is held on, and a
browser with no `:has()` keeps MUI's ripple.

MUI ties the ripple of the Space key to that pulsate, so pressing Space on a
keyboard-focused button shows the press on a `glass` button with no `ground`
alone. Every other button keeps its focus ring while Space is held, and a mouse
or touch press shows on every variant.

## Rendering as something else

`component` swaps the element the button renders as, and the button's props are
typed against it — so the target's own props are checked at the call site rather
than silently dropped:

```tsx
import { Link } from 'react-router-dom';

<Button component={Link} to="/orders/42" variant="solid" size="lg">
  Track my order
</Button>;
```

Three things are worth knowing:

- **`to` is typed.** `Button` is an `OverridableComponent`, so the generic
  carries the target's props through. Misspell `to` and it fails to compile.
- **The paint does not change.** Measured against the same button rendered as a
  `<button>`: identical box, background, padding, radius and type; hover still
  darkens; the class still names the size.
- **`href` alone is enough** when there is no router involved — MUI renders an
  `<a>` for it without a `component`.

The event handlers are typed on `HTMLElement` rather than `HTMLButtonElement`
for this reason: the element under the pointer is not always a button.

## Variants

### Solid

Default filled button with background color and high emphasis.

```tsx
<Button variant="solid">Solid Button</Button>
```

### Outline

Button with border and transparent background.

```tsx
<Button variant="outline">Outline Button</Button>
```

### Ghost

Minimal button with no border or background.

```tsx
<Button variant="ghost">Ghost Button</Button>
```

### Text

Minimal button with transparent background and optional active state styling.

```tsx
<Button variant="text">Text Button</Button>
<Button variant="text" active>Active Ghost Button</Button>
```

### Glass

Glassmorphism effect with blur and transparency.

```tsx
<Button variant="glass">Glass Button</Button>
```

### Gradient

Gradient background with smooth color transitions.

```tsx
<Button variant="gradient">Gradient Button</Button>
```

Its label takes the ink the palette implies, judged across BOTH ends of the
gradient rather than against `main` — `primary` runs `primary.main →
secondary.main`, and an ink that reads on the first says nothing about the
second. So a pale brand gets dark ink here exactly as it does on `solid`, and
a palette whose two ends disagree gets whichever ink survives the worse of
them. It used to be a stated `#fff`, which made this the one button in the
library a pale-branded store could not read.

## Accessibility

The Button component follows WCAG 2.1 AA guidelines:

- **Keyboard Navigation**: Supports Tab, Enter, and Space key activation
- **Focus Management**: a two-tone `:focus-visible` ring on `solid`, `gradient`, `outline`, `text` and `ghost` buttons (see [Keyboard focus ring](#keyboard-focus-ring))
- **ARIA Attributes**: Supports aria-label, aria-describedby, aria-pressed
- **Screen Reader**: Announces button state and content
- **Disabled State**: Properly communicates disabled state

### Keyboard Shortcuts

- `Tab`: Navigate to button
- `Enter`: Activate button
- `Space`: Activate button
- `Escape`: Cancel interaction (when applicable)

## Best Practices

1. **Use semantic colors**: Choose colors that match the action intent (danger for destructive actions, success for confirmations)

2. **Provide clear labels**: Button text should clearly describe the action

3. **Consider loading states**: Show loading spinner for async operations

4. **Size appropriately**: Use larger sizes for primary actions, smaller for secondary

5. **Maintain consistency**: Use the same variant for similar actions across the app

## Examples

### Form Actions

```tsx
<Stack direction="row" spacing={2}>
  <Button type="submit" variant="solid" color="primary">
    Submit
  </Button>
  <Button type="reset" variant="outline" color="neutral">
    Reset
  </Button>
  <Button variant="ghost" onClick={handleCancel}>
    Cancel
  </Button>
</Stack>
```

### Destructive Action

```tsx
<Button variant="solid" color="danger" icon={<DeleteIcon />} onClick={handleDelete}>
  Delete Account
</Button>
```

### Call to Action

```tsx
<Button variant="gradient" size="lg" glow pulse onClick={handleGetStarted}>
  Get Started Now
</Button>
```

### Navigation with Active State

```tsx
<Stack direction="row" spacing={1}>
  <Button variant="text" active>
    Home
  </Button>
  <Button variant="text">
    About
  </Button>
  <Button variant="text">
    Contact
  </Button>
</Stack>
```

## Theming

The Button component integrates with MUI's theme system:

```tsx
// Custom theme colors
const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2',
    },
    secondary: {
      main: '#dc004e',
    },
  },
});
```

## Performance

- Component uses React.forwardRef for ref forwarding
- Styled with MUI's styled API for optimal performance
- Animation effects use CSS keyframes for smooth 60fps animations
- Lazy loads icons when in loading state

## Testing

The Button component includes comprehensive test IDs for reliable automated testing.

### Test IDs

| Element         | Test ID Pattern                    | Description                          |
| --------------- | ---------------------------------- | ------------------------------------ |
| Button          | `{dataTestId}` or `'button'`       | Main button element                  |
| Icon            | `{dataTestId}-icon` or `'button-icon'` | Icon wrapper when icon prop provided |
| Loading Spinner | `{dataTestId}-loading` or `'button-loading'` | Circular progress during loading state |
| Loading Label | `{dataTestId}-busy-label` or `'button-busy-label'` | The label kept, transparent, under the spinner while loading |

### Testing Best Practices

1. **Always provide dataTestId for interactive buttons**

   ```tsx
   <Button dataTestId="submit-button" onClick={handleSubmit}>
     Submit
   </Button>
   ```

2. **Test loading state transitions**

   ```tsx
   const { getByTestId } = render(
     <Button dataTestId="save-btn" loading={true}>
       Save
     </Button>
   );

   const loadingSpinner = getByTestId('save-btn-loading');
   expect(loadingSpinner).toBeInTheDocument();
   ```

3. **Verify icon rendering**

   ```tsx
   const { getByTestId } = render(
     <Button dataTestId="delete-btn" icon={<DeleteIcon />}>
       Delete
     </Button>
   );

   const icon = getByTestId('delete-btn-icon');
   expect(icon).toBeInTheDocument();
   ```

4. **Test disabled states**

   ```tsx
   const { getByTestId } = render(
     <Button dataTestId="action-btn" disabled>
       Action
     </Button>
   );

   const button = getByTestId('action-btn');
   expect(button).toBeDisabled();
   ```

### Common Test Scenarios

#### Click Event Testing

```tsx
import { render, fireEvent } from '@testing-library/react';
import { Button } from '@procurement/ui';

test('handles click events', () => {
  const handleClick = vi.fn();
  const { getByTestId } = render(
    <Button dataTestId="test-button" onClick={handleClick}>
      Click Me
    </Button>
  );

  fireEvent.click(getByTestId('test-button'));
  expect(handleClick).toHaveBeenCalledTimes(1);
});
```

#### Loading State Testing

```tsx
test('shows loading spinner and disables button', () => {
  const { getByTestId, rerender } = render(
    <Button dataTestId="async-btn" loading={false}>
      Submit
    </Button>
  );

  const button = getByTestId('async-btn');
  expect(button).not.toBeDisabled();
  expect(() => getByTestId('async-btn-loading')).toThrow();

  rerender(
    <Button dataTestId="async-btn" loading={true}>
      Submit
    </Button>
  );

  expect(button).toBeDisabled();
  expect(getByTestId('async-btn-loading')).toBeInTheDocument();
});
```

#### Variant and Color Testing

```tsx
test('applies correct variant and color classes', () => {
  const { getByTestId } = render(
    <Button dataTestId="styled-btn" variant="outline" color="secondary">
      Styled Button
    </Button>
  );

  const button = getByTestId('styled-btn');
  expect(button).toBeInTheDocument();
  // Additional style assertions can be added based on your testing needs
});
```

#### Accessibility Testing

```tsx
test('supports ARIA attributes', () => {
  const { getByTestId } = render(
    <Button
      dataTestId="accessible-btn"
      aria-label="Save document"
      aria-pressed="false"
    >
      Save
    </Button>
  );

  const button = getByTestId('accessible-btn');
  expect(button).toHaveAttribute('aria-label', 'Save document');
  expect(button).toHaveAttribute('aria-pressed', 'false');
});
```

#### Icon Testing

```tsx
test('renders icon and hides during loading', () => {
  const { getByTestId, rerender, queryByTestId } = render(
    <Button dataTestId="icon-btn" icon={<SaveIcon />} loading={false}>
      Save
    </Button>
  );

  expect(getByTestId('icon-btn-icon')).toBeInTheDocument();
  expect(queryByTestId('icon-btn-loading')).not.toBeInTheDocument();

  rerender(
    <Button dataTestId="icon-btn" icon={<SaveIcon />} loading={true}>
      Save
    </Button>
  );

  expect(queryByTestId('icon-btn-icon')).not.toBeInTheDocument();
  expect(getByTestId('icon-btn-loading')).toBeInTheDocument();
});
```

### E2E Testing with Playwright

```typescript
import { test, expect } from '@playwright/test';

test('button click interaction', async ({ page }) => {
  await page.goto('/button-demo');

  const button = page.getByTestId('submit-button');
  await expect(button).toBeVisible();
  await expect(button).toBeEnabled();

  await button.click();

  // Verify loading state
  const loadingSpinner = page.getByTestId('submit-button-loading');
  await expect(loadingSpinner).toBeVisible();
});
```

## Related Components

- IconButton - For icon-only buttons
- ButtonGroup - For grouping related buttons
- ToggleButton - For togglable button states
- Fab - For floating action buttons
