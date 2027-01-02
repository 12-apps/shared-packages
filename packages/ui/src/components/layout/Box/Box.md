# Box

The layout primitive both renderers share.

`@12-apps/ui/mui/Box` is raw MUI: an `sx` prop and nothing a React Native
renderer could ever answer to. This `Box` is what a screen meant for both
platforms writes instead. Its props are a fixed vocabulary on the spacing
scale, and one resolver (`box-layout.ts`) turns them into the same numbers on
each side — `p={2}` is `theme.spacing(2)`, 16px on the web and 16dp on native.

```tsx
import { Box } from '@12-apps/ui/layout/Box';

<Box direction="row" gap={2} align="center" p={2} bg="paper" radius="lg" bordered>
  …
</Box>
```

## Props

| prop | type | notes |
|---|---|---|
| `p` `px` `py` `pt` `pr` `pb` `pl` | `number \| 'rem(N)'` | padding, in spacing units, or `'rem(12)'`, a length drawn at 12 design px that follows the type scale (native: 12dp), as `radius` spells it; the specific side wins over the axis, the axis over `p`. `pr` also takes a CSS length expression: [room at the screen's edge](#room-at-the-screens-edge) |
| `m` `mx` `my` `mt` `mr` `mb` `ml` | `number` `'auto'` | margin, same rules; `'auto'` takes the free room on that side, so `mt="auto"` pushes a box to the bottom of a column and `ml="auto"` to the end of a row. The parent must be a flex box on the web (`direction`, `align`, `justify` or `gap` set), or a grid: in a plain block CSS computes an auto top or bottom margin to 0 |
| `gap` | `number` `'rem(N)'` | between children, in spacing units or in design px that follow the type scale (see [A gap in rem](#a-gap-in-rem)); makes the box a flex container |
| `rowGap` `columnGap` | `number` | one axis's gap, in spacing units, over `gap` on that axis; makes the box a flex container |
| `direction` | `row` `column` `row-reverse` `column-reverse` | makes the box a flex container (`column` when only `gap`/`align`/`justify` is set) |
| `align` | `start` `center` `end` `stretch` `baseline` | `alignItems` |
| `justify` | `start` `center` `end` `between` `around` `evenly` | `justifyContent` |
| `wrap` | `boolean` | `flexWrap: wrap` |
| `flow` | `inline` `block` `none` | how the box sits among what is around it: in the line of text, on a line of its own, or [no box at all](#in-the-line-on-its-own-line-or-no-box) |
| `plain` | `boolean` | on `component="ul"`, `"ol"`, `"dl"` or `"fieldset"`: without the bullets, margin, padding and border the browser gives it; a list is [still announced as one](#a-list-without-its-look) |
| `hover` | `{ bg, borderColor, lift }` | the ground, the border and a [lift](#lifted-under-the-pointer) while [a pointer is over the box](#under-the-pointer) |
| `divided` | `boolean` | on a flex box: the theme's divider [between the children](#the-children-as-a-group) |
| `share` | `equal` `natural` | on a flex box: how [the children share its room](#the-children-as-a-group) |
| `hideWhenEmpty` | `boolean` | with nothing drawn inside, the box [takes no room](#the-children-as-a-group) and no gap of its parent |
| `text` | `{ align, color, ink, noWrap, size, wrapAnywhere }` | what the words inside look like, in `Text`'s own names and values: [the words inside](#the-words-inside) |
| `alignSelf` | `start` `center` `end` `stretch` `baseline` | where this box sits across its parent's line, over the parent's `align` (`alignSelf`) |
| `flex` | `number` | |
| `grow` `shrink` | `number` | `flexGrow` / `flexShrink`. Setting any of `grow`/`shrink`/`basis` writes all three, the unset ones at CSS's initial values (`0`, `1`, `auto`), and `flex` is then ignored: Yoga's own default `flexShrink` is `0`, so writing only one would shrink on the web and not on native |
| `basis` | `number` `'auto'` `'50%'` `'min-content'` | `flexBasis`, in px like `width`; `'min-content'` starts the box at its longest word, so in a row that wraps the box beside it goes below only when that word does not fit (see below; web only: Yoga has no such basis, so native starts at `0`) |
| `minHeight` | `number` `'auto'` `'50%'` `'px(56.5)'` `'calc(…)'` | the floor a shrinking box stops at; an expression as `height` takes one; `minHeight={0}` lets a flex child shrink below its content |
| `minWidth` | `number` `'auto'` `'50%'` `'px(56.5)'` `'min-content'` | the same floor across; `minWidth={0}` lets a flex or grid child shrink below its content; `'min-content'` stops a wrapping label at its longest word, so it wraps between words and never inside one (web only: Yoga has no content-sized floor, so native draws the box as with no `minWidth`) |
| `area` | `string` | the parent grid's named area the box sits in (`grid-area`); web only, since native lays out in flex |
| `scroll` | `boolean` `'end'` | scroll vertically when the content overflows, and only then; `'end'` also keeps the end in view (see below) |
| `bg` | `default` `paper` `raised` `sunken` `transparent` `inverse` `inverse-opaque` `selected` `hover` `divider` `white` `always-light` `soft-success` `soft-warning` `soft-danger` `soft-info` or a palette slot | a surface, or the slot's `main`; `soft-<signal>` is the host's soft ground for that signal (see [below](#a-soft-ground)); `white` is white by day and by night (see [below](#a-white-ground)); `selected` and `hover` are the theme's `action.selected` and `action.hover`, exactly; `divider` is the theme's divider colour as a ground, so the `gap` between children (and an empty cell) reads as a line; `inverse` is a ground in the body ink (`text.primary`), for a band the eye finds first — draw its text with `Text`'s `ink="inverse"`; `inverse-opaque` is that ink at 0.9 flattened on the paper, with no alpha, for a layer floating over content (see below); `raised`/`sunken` are the host's named surfaces (`theme.uiSurfaces`) on the web, and `background.paper`/`background.default` on native |
| `radius` | `sm` `md` `lg` `xl` `full`, a `number`, or a corner spelling | the theme's radius scale (2, 4, 8, 16 px by default), a corner in px between its steps, or one of the [corners](#corners) below |
| `corners` | `{ topLeft, topRight, bottomRight, bottomLeft }`, each a step of the scale or a `number` | the corners that differ from `radius`, in px, as in a [speech bubble](#one-corner-that-differs); one left out keeps the `radius` |
| `component` | an element name | what the box is on the web; see [`component`](#component) |
| `tint` | `{ color: palette slot, 'text' or 'text-secondary', alpha: number }` | a see-through wash: the slot's `main` (the body ink for `text`, the secondary ink for `text-secondary`) at `alpha`; wins over `bg`. Draw the text on it with `Text`'s `ink="onTint"` in the same colour |
| `ground` | `default` `paper` | an opaque surface of the page under a see-through `bg` or `tint` (`selected`, a wash), so what the box stands over never shows through it. Web: the fill is laid over it as a second layer; native: the one colour the two make. Nothing without a `bg` or a `tint` |
| `bordered` | `boolean` `top` `right` `bottom` `left`, or a list of them | a 1px border all round, on one edge only, or on the edges of a list (the others zeroed): `bordered={['top', 'bottom', 'left']}` is a tab that grows from the right edge of the screen |
| `borderColor` | `divider` `field` `on-sunken` `text` `text-secondary` `text-disabled` `transparent` or a palette slot | the border's colour, the divider by default (`text` is the body ink, `text-secondary` the secondary ink, `text.secondary`, which the `secondary` palette slot is not, and `text-disabled` the disabled ink, `text.disabled`, for a card that is switched off; `on-sunken` is the edge of a `raised` card on the `sunken` ground: the host's `theme.uiSurfaces.borderOnSunken` on the web, the divider when it states none and on native; `field` is the edge a resting input draws, the divider walked to 3:1 on the paper); `transparent` keeps the width with nothing drawn, so a row that gains a border when selected does not move; nothing without `bordered` |
| `bgStep` | `main` `solid` `deep` | which fill a palette `bg` paints, `main` by default; `solid` is the fill a native solid `Button` paints at rest: a brand's colour (`primary`, `secondary`) as typed, a signal's stepped until its ink reads, for a badge whose text takes `Text`'s `ink="onSolid"`; `deep` is the role's `main` with 22% black, in both modes, for a state one step past it; ignored on the surfaces, the soft grounds, the ink grounds, `selected`, `hover`, `divider`, `transparent` and under a `tint` |
| `borderStep` | `main` `light` `dark` `onWhite` `deepOnWhite` | which step of a palette slot `borderColor` draws, `main` by default (`light` reads on a dark page, as a coloured side stripe). `onWhite` is the edge of a `bg="white"` box, the colour `Text`'s `ink="onWhite"` draws: the slot's `main` by day and 35% toward black by night, and for `text` the day's body ink (the host's `common.black` at 0.87), both as typed; `deepOnWhite` is the same from the slot's `bgStep="deep"` colour. Otherwise ignored on `divider`, `field`, `on-sunken`, `text`, `text-secondary`, `text-disabled` and `transparent` |
| `borderAlpha` | `number`, 0 to 1 | the alpha `borderColor` is drawn at, on the step `borderStep` names: `borderColor="info" borderAlpha={0.25}` is a quarter of `info.main`. It applies to a palette slot, `text`, `text-secondary` and `text-disabled`; ignored on `divider`, `field`, `on-sunken` (a host's value may carry its own alpha) and `transparent`, without `bordered`, and on `outline` and `focusRing` |
| `borderWidth` | `0` `1` `1.5` `2` `3` `4` `5` `6` `8` | how thick `bordered` draws, in px; 1 by default. 5 to 8 are a TV's weight, or a side stripe (`bordered="left"`). `0` takes off the border the browser gives a `BoxButton`, in forced colours too, where a `transparent` one shows |
| `borderStyle` | `'solid'` `'dashed'` | how `bordered` draws its line; `'solid'` by default |
| `transition` | `'colors'` `'spacing'` `'filter'` `'lift'` | one named 200ms ease on the web: `colors` eases the border and ground colours, `spacing` the padding, `filter` the `grayscale`, `lift` the colours, the shadow and the rise of [`hover.lift`](#lifted-under-the-pointer); written only under `prefers-reduced-motion: no-preference`, so a person who asked for less motion gets the end state at once, as native always does |
| `opacity` | `0`-`1` | how see-through the whole box is; the layout is unchanged |
| `grayscale` | `boolean` `'faded'` | `true`: the box and its content in greys (`filter: grayscale(1)`), for a screen whose live data has stopped; never faded, and native draws it unchanged. `'faded'`: 0.6 grey at 0.4 opacity in one filter, for what is out of reach for now; it takes the place of `inert`'s dim, and native draws the opacity alone (NATIVE-NOTES) |
| `shadow` | `none` `xs` `sm` `md-tight` `md-faint` `md-soft` `md` `md-strong` `md-left` `md-right` `lg` | a shadow in the theme's black, straight down but for two, following the `radius`: `xs` 0 1px 2px at 0.05, `sm` 0 1px 4px at 0.2, `md-tight` 0 2px 6px at 0.18, 0 2px 8px at 0.08, 0.2, 0.22 and 0.25, `md-left` and `md-right` 2px to that side with a 6px blur at 0.22, for a tab flush with the other edge of the screen, and `lg` 0 12px 18px at 0.3, for a box held up off the page. A `doneRing` plays over it. `none` states the box flat, over a shadow another rule gives it. None by default |
| `shadowColor` | `text` | draws the `shadow` in the theme's body ink, dark by day and a pale edge by night, where black would not be seen. Nothing without `shadow` |
| `bgFade` | `boolean` | fades the ground in from the top: clear at the top edge, 0.93 of it at 40% of the height, solid from 78%, for words over the foot of a photo (give it some `pt`, so no line sits on the clear part). Only on `default`, `paper`, `raised` and `sunken`, with no `tint`; ignored elsewhere. Native draws the ground solid |
| `scale` | number | draws the box this many times its size without moving anything around it |
| `transformOrigin` | `'center'` `'top left'` … | the point `scale` grows from; the centre by default |
| `columns` | `number`, a list of tracks, or `{ min, atLeast?, atMost? }` | makes the box a grid: `2` is two equal columns that never widen for content (`minmax(0, 1fr)`); a list is each column's track; `{ min }` is as many equal columns as fit (see [Columns that fill](#columns-that-fill)). `gap`/`rowGap`/`columnGap` space the cells and the rows pack at the top. Native lays the cells out in a measured wrapping row (see below) |
| `rows` | a list of tracks | the grid's rows in order (web) |
| `autoRows` | a track | every row the template does not name (`{ min: 118, max: 'auto' }`); native keeps a px minimum only |
| `container` | `string` | names the box a container its descendants' `below` measure (`container-type: inline-size` on the web; native measures the box); any string, written to CSS as a safe `box-…` identifier |
| `below` | `{ width, from?, container?, wrap?, hidden?, show?, direction?, columns?, rows?, pr?, minTapSize? }`, `{ from, … }`, `{ phoneOrTouch: true, … }` or a list | what the box changes while its container (named, or the nearest) is narrower than `width`, or at least `from` ([going up](#going-up-and-between-two-widths)): wrap a row, leave the layout, turn, change the grid's columns or rows (`columns` or `rows` makes a flex box a grid while the entry holds; `rows` is web only, as `rows` is), change its right padding (`pr`), or hold every button and link inside to a [touch floor](#a-touch-floor-under-controls-the-box-is-handed) (`minTapSize`, web only). `phoneOrTouch` instead holds on a phone or a touch screen (a viewport under `md`, or a coarse pointer; always on native): the separator before a `Button` `inline` action, which takes its own line there |
| `outline` | `{ width, color?, offset? }` | a ring outside the border that takes no room (a selected card); `primary` unless it names a colour |
| `doneRing` | `boolean` | a brief `success` halo that confirms something done on the box, played once each time it goes from `false` to `true` (and on a mount with it `true`): 4px out of the edge at 35%, gone in 750 ms. It takes no room, leaves `outline` alone and draws nothing for a person who asked for less motion |
| `halo` | `breathingHalo(role)` or `growingHalo(role, { pace, from, step })`, from `@12-apps/ui/box-extras` | `breathingHalo`: a ring that stays for as long as the box has it: something on the box waits for a person. It breathes from 2px at 15% to 5px at 45% and back every 1.6 s in the palette role's `main`, outside the border, over the box's own `shadow`; it takes no room and leaves `outline`, the border and its colour alone, and is drawn instead of a `doneRing`. The px are design px, so the ring follows the density and the text size. For a person who asked for less motion it stands still at 3px and 35%. The value carries its own drawing, so an app that uses none ships none. `growingHalo`: discs in the role's `main` (or the `step` named, as `bgStep`) that grow out of the box and fade: `pace` `soft` (one, to 1.4 times in 3 s), `strong` (two, to 1.9 times in 1.8 s) or `urgent` (two, in 1 s), `from` the `center` or the `left` or `right` side. Hand it to an empty box with a `position`, laid behind the control it marks; it draws nothing for a person who asked for less motion, so the control says the same in its own look |
| `focusRing` | `{ width, color?, offset? }` | the same ring, only while the keyboard holds the focus (`:focus-visible`; web) |
| `overflowX` `overflowY` | `hidden` | clip one axis; native has one `overflow` and clips both |
| `cursor` | `pointer` `zoom-in` `default` `help` `not-allowed` | the pointer over the box: `pointer` on what a click acts on, `zoom-in` on what a click enlarges, `help` on what explains itself in a bubble, `not-allowed` on a choice drawn but not available now (it only draws: say why in words). Native: `pointer` and `default` only |
| `width` `height` | `number` `'auto'` `'50%'` `'px(24)'` | what both renderers accept as a size; [`px(N)`](#a-measured-length-pxn) keeps its px at any text size. `height` also takes a CSS length expression, web only: [a panel as tall as the rest of the page](#a-panel-over-the-page) |
| `maxWidth` | `number` `'auto'` `'50%'` `'px(320)'` | the ceiling a growing box stops at across |
| `maxHeight` | `number` `'50%'` `{ viewportMinus: number }` | the ceiling down the page: a number above 1 is px (it does not follow the type scale), 1 or less that fraction of the parent, `{ viewportMinus: 96 }` the viewport's height less 96px, following a rotation or a resize. `minHeight` wins over it. With `scroll`, what does not fit scrolls. The web also takes every value MUI's `maxHeight` does |
| `aspectRatio` | `number` | width over height (`4 / 3`, `1`); the unset side follows the set one |
| `overflow` | `hidden` | clip the children to the box and its `radius` |
| `position` | `relative` `absolute` `fixed` `sticky` `static` | `relative` makes the box the frame its `absolute` children are placed in; `fixed` places it against the viewport, which native draws `absolute`, against its parent; `sticky` keeps it in view at its offset (`top={16}`) while its parent scrolls past. Native has no `sticky`: the box is drawn in place and its offsets are ignored. `static` is a box in its own place on both, for one that is `sticky` only at times |
| `takesNoRoom` | `boolean` | a `sticky` box that takes [no room in the flow](#a-pinned-box-that-takes-no-room), pulled up by its own `height`; a `below` entry takes it too. Native: nothing |
| `bleed` | `'end'` | runs out through `AppFrame.Main`'s end gutter to its very edge, under its `endRoom` too, and pads the content back by that much: the larger of that Main's own gutter (its `p`, per breakpoint) and the room. Wins over `mr` and `pr`; a `below` entry's `pr` and, on web, the caller's `sx` win over it. Nothing outside a `Main`, nor in a dialog, sheet or other layer opened from one, web and native |
| `inset` `top` `right` `bottom` `left` | `number` `'50%'` `'px(-16)'` | offsets, px, a percentage, or a [measured `px(N)`](#a-measured-length-pxn); a side set on its own wins over `inset`. On a `sticky` box `top` also takes a [CSS expression](#under-a-bar-that-sticks) |
| `hang` | `{ side: 'above' \| 'below', gap: number }` | hangs the box outside an edge of the box it stands in, centred across it and `gap` px away: a small control under a round one. The parent is the positioned one (`position="relative"`); the box takes no `position`, offset or `scale` of its own. It starts at the parent's middle, so its words wrap at half the parent's width: give a box that holds words its own `width` |
| `zIndex` | `appBar` `drawer` `modal` `snackbar` `tooltip` `stackedOverlay` or a `number` | a layer of the theme's `zIndex` scale (`stackedOverlay` clears a stack of sheets, `tokens/layers`), or a small number ordering siblings inside one positioned box |
| `androidElevation` | `number` | Android's `elevation`, only for a box that asks for it (see below); iOS and the web draw nothing |
| `pressLayer` | `boolean` | an empty `absolute` box that [widens a control's press room](#a-wider-press-room); native keeps it a view of its own, so a touch lands on it. Web: nothing |
| `inert` | `boolean` | a function kept on screen but out of reach: the theme's disabled opacity (0.38), no text selection, nothing inside pressable or focusable, out of the accessibility tree. Web: the `inert` attribute and `aria-disabled`; native: `pointerEvents: 'none'`, `accessibilityState.disabled` and `aria-hidden`. An `opacity` on the same box wins over the dim: `opacity={0} inert` holds the room and draws nothing |
| `hidden` | `boolean` | not drawn and out of the accessibility tree, and still mounted, so what it holds keeps its state for when it shows again (the other half of a choice). Web: the `hidden` attribute and `display: none`; native: `display: 'none'`, `aria-hidden`, `importantForAccessibility` and `accessibilityElementsHidden`. In a grid a hidden item takes no cell |
| `focusable` | `boolean` | a place the screen moves the focus to from code (`ref.current.focus()`), such as a refused save's message: never a Tab stop and no focus ring, since it is a place to land, not a control. Web: `tabIndex={-1}` and no outline on `:focus`; native: `tabIndex={-1}`, not `accessible`, so the controls it holds stay their own screen-reader elements |
| `scrollMarginTop` | `number` | how far below the scroller's top edge a box brought into view from code (`revealKey`, or the web's `ref.current.scrollIntoView()`) stops, in spacing units like `mt`, such as a refused write's message at the top of a dialog. Web: `scroll-margin-top`; native: what `revealKey` keeps over the box |
| `revealKey` | `string \| number` `{ key, align? }` | brings the box into view in the scroller around it when it is first drawn with a key and each time the key changes, by only as much as it needs: a refused write's message at the top of a scrolled dialog. The same key moves nothing, so pass a count of the attempts, not the words. A box fully in view, or with no scroller round it, moves nothing; the focus stays where it is. Web: the browser's `scrollIntoView({ block: 'nearest' })`, at once; native: the reveal a refused form uses for its fields, clear of the keyboard. `{ key, align: 'start' }` puts the box's top at the scroller's top edge instead (`scrollMarginTop` below it), in view or not: a row the screen comes back to, whose content has to be seen and not only its head. A new `align` with the same key moves nothing |
| `scrollMarginBottom` | `number` | the same room under the box, for one that stands above a bar over the scroller's foot: it stops that far above the bottom edge, and a box closer to it than that is moved. Web: `scroll-margin-bottom`; native: what `revealKey` keeps under the box |
| `controlsScrollMargin` | `{ top?, bottom? }` | the same room for every control INSIDE the box, when the focus brings one into view: [under a bar that sticks](#under-a-bar-that-sticks), Tab never stops on a button behind it. Each side in spacing units or a CSS expression; a control's own `scrollMarginTop` wins. Native: nothing |
| `testID` / `dataTestId` | `string` | either spelling; rendered as `data-testid` on the web |

On the **web** every other prop of MUI's `Box` is accepted too, `sx` included —
it is applied after the resolved layout, so it still wins. On **native** the
extras are a `View`'s own (`style`, `onLayout`, `accessibilityLabel`…).

```tsx
// A column that does not fit: the message takes the room and never shrinks,
// the band gives way first, down to its floor; the body scrolls past that.
<Box flex={1} direction="column" minHeight={0} scroll>
  <Box grow={1} shrink={0} basis="auto">…</Box>
  <Box grow={0} shrink={1} basis={250} minHeight={152}>…</Box>
</Box>
```

```tsx
// A bar over a camera pane, and the frame it sits in (FUT-6991).
<Box position="relative" overflow="hidden" flex={1} minHeight={0}>
  <Box position="absolute" top={0} left={0} right={0} zIndex={2}>…</Box>
  <Box position="absolute" inset={0} align="center" justify="center">
    <Box width={240} aspectRatio={1} bordered borderColor="primary" radius="lg" />
  </Box>
</Box>
```

```tsx
// A board that answers to the space it is given (FUT-7042): two columns of
// cards, one under 700; the header wraps under 900; the subtitle leaves under 1600.
<Box container="board" direction="column" height="100%">
  <Box direction="row" align="center" gap={1.5} below={{ width: 900, container: 'board', wrap: true }}>
    <Text size={60} weight="black">…</Text>
    <Box shrink={1} minWidth={0} below={{ width: 1600, container: 'board', hidden: true }}>
      <Text truncate size={26} color="secondary">…</Text>
    </Box>
  </Box>
  <Box columns={2} autoRows={{ min: 'min-content', max: 104 }} gap={1.25} below={{ width: 700, container: 'board', columns: 1 }}>
    <Box direction="row" radius={14} bordered outline={selected ? { width: 2 } : undefined} focusRing={{ width: 3 }} cursor="pointer">…</Box>
  </Box>
</Box>
```

A track is design px (`104`, written through `rem` on the web), `auto`,
`min-content`, `max-content`, a share (`'1fr'`), or a range between two of them
(`{ min, max }`, CSS's `minmax`). A `below` width is design px too, through
`rem`: `width: 900` is "narrower than 900", exactly (`width < 56.25rem`).

### Going up, and between two widths

`from` is the other side of the line: the entry holds while the container is at
least that wide, and under `width` when it has one too (`from` in, `width`
out). Where two entries that hold set the same prop, the later one wins.

```tsx
// One column, three from 560, then four and six as the wider pane grows.
<Box columns={1} gap={1} below={[
  { container: 'list', from: 'px(560)', columns: 3 },
  { container: 'pane', from: 'px(960)', width: 'px(1440)', columns: 4 },
  { container: 'pane', from: 'px(1440)', columns: 6 },
]}>…</Box>
```

A plain number follows the type scale; `'px(560)'` is that very px whatever the
text size, for a line a host measured in px.

`show` draws the box ONLY while its entry holds, the other side of `hidden`: a
pair of twins that swap at one line. The box keeps the `display` it has. With
several `show` entries, one that holds is enough, and a `hidden` that holds still
hides the box. A box with no such container around it is drawn.

```tsx
<Box below={{ container: 'sheet', width: 'px(360)', hidden: true }}><CloseButton /></Box>
<Box below={{ container: 'sheet', width: 'px(360)', show: true }}><BackButton /></Box>
```

## A touch floor under controls the box is handed

`minTapSize` holds every button and link inside the box to at least that height
and width while the entry holds, for a slot a host fills with its own controls.
A number is design px and follows the text size, as `width` does; `'px(40)'` is
40 px at every text size:

```tsx
<Box direction="row" gap={1} below={{ width: 'px(600)', minTapSize: 'px(40)' }}>{actions}</Box>
```

Web only. A device cannot restyle a child's control, so there each control brings
its own size. For a `Button` you draw yourself, use its `minTapHeight` or `tapSize`.

## Under a bar that sticks

A bar's height the page keeps in a custom property reaches a box in two props,
each taking a CSS length expression (`calc()`, `var()`, `min()`, `max()`,
`clamp()` or `env()`) that the web writes as it is:

```tsx
<Box controlsScrollMargin={{ top: 'calc(var(--bar-height, 0px) + 8px)', bottom: 2 }}>
  <Box position="sticky" top="var(--bar-height, 0px)" zIndex={1} bg="paper">…</Box>
  …rows with buttons
</Box>
```

`top` reads an expression only with `position="sticky"`; on another box it
writes nothing. `controlsScrollMargin` is the `scroll-margin` of the buttons,
links, fields and tab stops inside, never of the box: the browser scrolls the
focused control into view, not its row. When one such box is inside another,
the rule written to the page later wins, not the nearer box: set it on one of
them. Native draws nothing for either.

## A panel over the page

```tsx
<Box position="fixed" inset={0} zIndex="modal" bg="paper">…</Box>
<Box height="calc(100dvh - var(--bar-height, 0px))" direction="column">…</Box>
```

`height` and `minHeight` take the same expressions, never a plain CSS string
such as `100dvh` or `2rem`. On the web `maxHeight` takes any CSS string.

Native has neither. A `fixed` box is `absolute` there: it is placed against its
parent and scrolls with it, so make a box that covers the screen a child of the
screen's root, outside its scroller. A height written as an expression is left
out, with a warning in development: the box is as tall as its content, or as
its `grow` makes it. `maxHeight={{ viewportMinus: 96 }}` is a ceiling both
renderers draw.

## A pinned box that takes no room

A bar that comes into view over the content, without moving what is under it,
is a sticky box with `takesNoRoom`. It needs a `height` (a number or `px(N)`),
which is what it is pulled up by; `mb` yields to it. A `below` entry can turn
it on or off per container width:

```tsx
<Box
  position="sticky"
  top={0}
  zIndex={3}
  height={57}
  bg="default"
  bordered="bottom"
  below={{ from: 360, takesNoRoom: true, hidden: !shown }}
>
  …the bar
</Box>
```

Under 360 the bar is in the flow and takes its own row; from 360 it lies over
the content while `shown`. Web only.

The pull is the bar's own height, so a parent's `gap` stays between its
neighbours, and a column that may shrink the bar needs that turned off
(`shrink={0}`), or what follows starts above it.

Keep it out of a `share` box: `share` sizes the bar itself, so the pull no longer
matches it and what follows is drawn over or under its place.

## Room at the screen's edge

Something that floats at the right edge can cover what is under it. A page that
keeps the strip it covers in a custom property gives it to a box as `pr`, and
the browser reads it live: with nothing there the property is unset and the
room is the fallback.

```tsx
<Box pr="var(--edge-room, 0px)">…</Box>
```

A `below` entry takes `pr` too, for a page whose own gutter is already part of
the strip on the narrowest screens:

```tsx
<Box container="ground">
  <Box below={[
    { container: 'ground', from: 'px(328)', width: 'px(568)', pr: 'var(--edge-room, 0px)' },
    { container: 'ground', width: 'px(328)', pr: 'max(0px, calc(var(--edge-room, 0px) - 16px))' },
  ]}>…</Box>
</Box>
```

Inside `AppFrame.Main`, `endRoom` does this for the whole page. Native has no
custom property: an expression draws nothing there and the side keeps what is
under it (the box's own `pr`, `px` or `p`); spacing units in an entry are drawn.
`RowButton`, `TargetCard` and `Screen` take spacing units only.

## A name beside its value

A long name and an amount on one line: the words fold beside the amount, the
amount goes below only when the longest word no longer fits beside it, and a
word is cut only when it is wider than the whole line.

```tsx
<Box direction="row" wrap columnGap={1}>
  <Box grow={1} shrink={1} basis="min-content" minWidth={0}>
    <Text wrapAnywhere="break-word">{name}</Text>
  </Box>
  <Box ml="auto"><Text noWrap>{amount}</Text></Box>
</Box>
```

Both halves are needed. `wrapAnywhere` alone (`overflow-wrap: anywhere`) takes
the longest word out of the min-content width, so the box starts at one letter
and the amount never goes below. On native the box starts at `0`, so the amount
stays beside the name and a word that does not fit is broken.

## A scroller that keeps its end in view

`scroll="end"` scrolls to the end once the box is laid out and again whenever
the height of its content or of the box changes, growing or shrinking, with no
animation: a chat, a log, a ticket's lines. A reader who scrolled up is brought
back down at the next change of height; a re-render that changes no height
leaves the scroll alone. On native the scroll follows one frame after the
change, once the new layout is on screen.

On native this mode also sets `keyboardShouldPersistTaps="handled"`, so one tap
reaches a control inside while the keyboard is open. It applies ONLY with
`scroll="end"`: a plain `scroll` box keeps React Native's default, where the
first tap closes the keyboard. A `ScrollView` nested inside, or outside, needs
the same prop for the tap to get through.

## `inverse` or `inverse-opaque`

`inverse` is `text.primary` as the theme writes it, which may carry alpha: use
it for a band that sits on the page. `inverse-opaque` is that ink mixed at 0.9
into `background.paper`, with no alpha: use it for a layer floating over other
content (a toast, an undo bar), so nothing shows through. Draw the text of
either with `Text`'s `ink="inverse"`.

## A white ground

`bg="white"` is white in the light and the dark scheme alike: the tile behind a
QR code, which a scanner reads dark on light. Theme inks do not read on it at
night: it holds a code or an image, not `Text`. `bg="always-light"` is the same
ground by its role, for a screen that may not name a colour.

```tsx
<Box bg="white" p={2} radius="lg">
  <QRCode value={address} size={200} />
</Box>
```

## A card in its reading's colour

A wash and a border of one colour, the border at an alpha: `tint` draws the
ground, `borderAlpha` the edge. `text-secondary` is the theme's secondary ink,
for a state with no role colour; its text takes `Text`'s `color="secondary"
ink="onTint"`.

```tsx
<Box tint={{ color: 'info', alpha: 0.08 }} bordered borderColor="info" borderAlpha={0.25} radius="md" p={1.5} />
<Box tint={{ color: 'text-secondary', alpha: 0.08 }} bordered borderColor="text-secondary" borderAlpha={0.25} radius="md" p={1.5} />
```

## Words on a fill

State the fill with `bg`, never through `sx`, and name the ink with the fill's
colour: `onFill` is then calculated on what the `Box` painted. The plain inks need no
name. The `Box` hands every ink down as the theme typed it and says which fill it
painted; what writes straight on that fill (a label, a `Text` with no `color` or
`secondary`, and on the web your own words that state no `color`) keeps the typed
ink where it reads there at the declared contrast, and takes the nearest ink that
does where it does not.

```tsx
<Box bg="primary" p={2}>
  <Text color="primary" ink="onFill">Reads on the fill</Text>
</Box>
```

Paper inside a filled `Box` is a `Card` or a `Box` with `bg="paper"`. Those two,
a part with an opaque paper of its own (a `Menubar`), and anything opened over the
page (a dialog, a menu, a popover) are on the page again; a `glass` card is held
on the mix of its paper and the fill.
A see-through wash a part of the package lays on the fill (a `section` `Card`, a
`Banner`, a chosen card of a `RadioGroup`) is counted with it.

**A paper you paint yourself inside a filled `Box` keeps the fill's ink.** No one
knows of a ground drawn with `sx`, a `style`, a raw `Paper` or a raw `View`: plain
words and `Text` on it take the ink of the fill, and so do a label and a helper, so
they can become unreadable, white on a white paper (on native a bare word is never
drawn in a `View`, so there it is `Text`, a label or a helper). Put a `Box` with `bg="paper"`
directly inside it, and its words have the page's inks again:

```tsx
<Box bg="danger">
  <div style={{ backgroundColor: 'white' }}>
    <Box bg="paper">Plain words and <Text>Text</Text> read as on the page</Box>
  </div>
</Box>
```

The `Box` paints the theme's paper over yours; with nothing else on that ground, use
the `Box`, or a `Card`, in its place.

A host theme inside the `Box` keeps the fill.
A `tint`, `bg="selected"` or `bg="hover"` inside it lies over the fill, and
`onFill` is calculated on the two together.

## The words inside

```tsx
<Stack text={{ align: 'center', color: 'secondary' }}>
  <Heading level="h3">Pedido enviado</Heading>
  <Text>Acompanhe a entrega por aqui.</Text>
  <Text color="success">Pago</Text>
</Stack>
```

`text` says once what each `Text` inside would say for itself: `align`, `color`,
`ink`, `noWrap`, `size` and `wrapAnywhere`, with `Text`'s own values (`size` in px
or `px(N)`, not a step). It is on `Box` and `Stack`.

- **The nearest one wins, key by key.** What a `Text` states for itself wins over
  the box, and a box inside another wins over the one outside. A key nobody nearer
  states still comes from further out.
- **A key left out and a key set to `undefined` are the same.** A `Text` with
  `color={undefined}` takes the box's colour.
- `Heading` takes `color` and `align`: it has no other of these props.
- `InlineText` takes the `color` and the `ink` of the box it stands in, and
  no other key: it stays in its line. Inside a `Text` it follows that `Text`, as before.
- A `Text` that states `lines` or `preserveLines` ignores the box's `noWrap`.
- A bare string is not a `Text`: `text` does not reach it. Write the words in a
  `Text`.
- **`size` is written on the web box too**, and the `Text` inside inherits it, so a
  page that sets another `font-size` on the box reaches the words, which also keep the
  letter spacing of the page around the box. A `Heading` and a
  `Text` inside a `Text` keep their own size.
- **`wrapAnywhere` is the exception.** The web box also writes it as its own
  `overflow-wrap`, which CSS hands down to everything inside: a bare string, a widget
  the screen is given, a part of this package. A `Text`, a `Paragraph` or a box inside
  that states `wrapAnywhere={false}` keeps its words whole, inside a part of this
  package too. Native breaks a long word anywhere already.

**It reaches your own words, never the inside of a part of this package** (but for `wrapAnywhere`, above). The label
of a `Button`, the message of an `Alert`, a dialog opened from inside the box: each
draws as it does anywhere else. A `Text` you hand to a part follows the part:

| the part | your `Text` in it |
|---|---|
| only places what it is given, with no paper of its own (`Columns`, `List`, `ScrollArea`) | takes the box's words |
| has a paper, a frame or an ink of its own, or opens over the page (`Card`, `Alert`, `Dialog`) | does not take them |

So a `Card` in the box starts clean. Say it again on what is inside the card:

```tsx
<Box text={{ align: 'center' }}>
  <Text>Centred</Text>
  <Card>
    <Box text={{ align: 'center' }}>
      <Text>Centred too</Text>
    </Box>
  </Card>
</Box>
```

**The answer goes by the prop WRITTEN, not by its value.** `text={on ? words : undefined}`
keeps the children in the same place, so turning it never mounts them again. A box
that had no `text` at all and is given one mounts its children again.

### Which ink on which ground

A colour from the box draws exactly as the same colour on the `Text`. The ground
does not choose the ink for you: on a ground that is not the page or a paper, name it.

| ground | say | why |
|---|---|---|
| `default`, `paper`, `raised`, `sunken`, `transparent` | the `color` alone | 4.6:1 or more |
| `soft-success`, `soft-warning`, `soft-danger`, `soft-info` | `ink: 'onTint'` | 4.9:1 or more; the plain ink falls to 4.1:1 |
| `hover` | `ink: 'onTint'` | 5.1:1 or more; the plain ink falls to 4.2:1 |
| `selected` | `ink: 'onTint'` | 4.5:1 or more; the plain ink falls to 3.2:1. In the dark `danger` stays at 3.9:1: use `neutral` |
| a `tint` | `ink: 'onTint'`, in the tint's own colour | 4.5:1 or more at an alpha of 0.18; another colour falls to 4.2:1, and over a `text` or `text-secondary` tint to 3.6:1 |
| a palette slot, `bgStep="solid"` too, `white`, `always-light`, `inverse`, `inverse-opaque` | `ink: 'onFill'` | 4.5:1 or more; the plain ink can vanish (1:1) |

`neutral` reads on every one of them with no `ink`. Measured in the default themes,
light and dark, on both renderers (`words-around.contrast.cases.tsx`).

The numbers are the default palette's, where `neutral` is safe on every row. A host's own
brand colour can fall under 4.5:1 even with `ink: 'onTint'`: two other brands went down to
3.2:1 on the dark `selected`. The `Text` that names the colour itself reads the same there.
On your own palette measure each pair, or say `neutral`.

## A soft ground

`bg="soft-success"`, `soft-warning`, `soft-danger` and `soft-info` paint the
host's soft ground for a signal: `softSignal(theme, signal)` on the web, which
is `theme.uiSoftSignal` when the host states one and otherwise the paper
blended 8% toward the signal's `main`; `soft-danger` reads the `error` signal.
It is opaque, so nothing shows through it. A `tint` still wins, and `bgStep`
does nothing.

A `Text` is not held on the box it sits in, so the text states its ink, or the box
states it once for all of them with [`text`](#the-words-inside):

| ground | ink for text on it |
|---|---|
| `soft-success` | `Text color="success" ink="onTint"`, or `color="neutral"` |
| `soft-danger` | `Text color="danger" ink="onTint"`, or `color="neutral"` |
| `soft-info` | `Text color="info" ink="onTint"`, or `color="neutral"` |
| `soft-warning` | `Text color="warning" ink="onTint"`, or `color="neutral"` |

Each pair holds the contrast the theme declares (4.5:1 unless it says
otherwise), light and dark (`Box.soft-ground.contrast.test.ts`). The signal's
plain `main` ink is held on the page and the surfaces, not on a soft ground.

```tsx
<Box bg="soft-success" bordered borderStyle="dashed" borderColor="success" radius="md" p={1.5}>
  <Text color="success" ink="onTint">Livre</Text>
</Box>
<Box bg="raised" bordered borderColor="on-sunken" transition="colors" radius="md" p={1.5} />
```

## A layer on Android

`zIndex` alone orders layers the same way it always did. Android also draws by
`elevation`, so a floating layer that must sit above an elevated sibling says so
with `androidElevation`, which brings Android's shadow with it:

```tsx
<Box position="absolute" left={16} right={16} bottom={16} zIndex={40} androidElevation={40} bg="inverse-opaque" radius="md" p={2}>
  <Text ink="inverse">…</Text>
</Box>
```

## A wider press room

A link of one line of words is short to press. An empty `absolute` box inside
it, reaching past its edges, takes the press for it, and leaves the focus ring
round the words. Say `pressLayer` on that box: a device draws no view for a box
that only lays out, and a touch lands only on a view, so without it the room is
lost there. The web writes nothing for it.

```tsx
<BoxLink to="/plans" position="relative" underline="none">
  <Text as="span" underline>See every plan</Text>
  <Box pressLayer position="absolute" top="px(-8)" bottom="px(-8)" left={0} right={0} />
</BoxLink>
```

## `component`

On the web a box is a `div`; `component` makes it another element, with that
element's own attributes, events and `ref` typed:

```tsx
<Box component="label" htmlFor="name" ref={labelRef}>…</Box>
<Stack component="ul" gap={1}>
  <Box component="li">…</Box>
</Stack>
```

The typed elements (`BoxElement`) only show or group content: `div`, `span`,
`p`, `section`, `article`, `aside`, `header`, `footer`, `main`, `nav`,
`figure`, `figcaption`, `address`, `h1` to `h6`, `strong`, `b`, `em`, `small`,
`s`, `mark`, `code`, `pre`, `kbd`, `output`, `blockquote`, `ul`, `ol`, `li`,
`dl`, `dt`, `dd`, `label`, `time`, `fieldset`, `legend`, `details`, `summary`,
`table`, `caption`, `colgroup`, `col`, `thead`, `tbody`, `tfoot`, `tr`, `td`
and `th`. Any other value still works as before and is deprecated in the type:
a control has a component of its own. The element keeps the browser's default
styles (a `p`'s or an `ul`'s margin), which `m={0}` removes. For all of a list's look, use [`plain`](#a-list-without-its-look).

On native `component` picks no element and reaches no react-native prop, and
neither do the element's own attributes (`htmlFor`, `dateTime`, `disabled`,
`open`, `colSpan`, `scope`…): a `fieldset`'s `disabled` disables nothing there.
`h1` to `h6` get the heading role and level, unless the box names a `role` or
`accessibilityRole` of its own. The box is not made `accessible` (on iOS that
would hide the controls inside it from VoiceOver), so iOS may not announce the
role on a `View`: a heading of text alone may pass `accessible` (a native prop: web's types refuse it).

## In the line, on its own line, or no box

```tsx
<Box component="span" flow="inline" direction="row" gap={0.5} align="center">…</Box>
<Box component="span" flow="block">…</Box>
<Box flow="none" below={{ width: 600, hidden: true }}>…</Box>
```

`flow="inline"` puts the box in the line of text. With `direction`, `gap` or
`align` it is an inline flex box, and with `columns` an inline grid. Write
`direction="row"`: with `align` alone a `Box` is a column. With none of them it
takes no `width` or `height`, as any inline element.

`flow="block"` gives an element that is inline by nature a line of its own. A
box with a flex prop or a grid already has one.

`flow="none"` draws no box: the children belong to the parent, as if they were
written there. The box's own ground, padding, gap, border and size draw nothing,
and so its `bg` never changes the colour of the words inside.
What the box does besides look, it still does: `inert` shuts off all it holds,
and a press or a focus inside reaches its handlers.
Never on an element with a role, a name or the focus: a browser may drop them,
and a phone does. Development says so in the console, on the web and on native.

`below`'s `hidden` and `show` win over `flow`. Its `columns` and `rows` make the
box a grid there (an inline one with `flow="inline"`), except with
`flow="none"`: no box is drawn at any width, so there is no grid either. Nor is it
a `container`: a `below` inside measures the one around it.

## Under the pointer

```tsx
<Box bg="paper" bordered hover={{ bg: 'hover', borderColor: 'primary' }}>…</Box>
```

`hover` takes the values `bg` and `borderColor` take, and holds while a mouse or
a pen is over the box. Over any ground, plain words keep to the contrast the
theme declares: under the pointer they take the ink a still box of that ground
gives them. Name `ink="onFill"` for words that take a palette fill's own ink
under the pointer. At rest they are a plain ink of the page, not the brand
colour. Use it for a fill of the palette only (`primary`, `error`…): on
`selected`, on `hover` and on the soft grounds it can fall under 4.5:1, to 3.2:1
with some brands, so leave the words plain there.

```tsx
<Box bg="paper" hover={{ bg: 'primary' }}><Text>…</Text></Box>
<Box bg="paper" hover={{ bg: 'primary' }}><Text color="primary" ink="onFill">…</Text></Box>
```

What `hover` leaves out stays as the box has it, and a `hover.bg` replaces a
`tint`. `borderColor` colours the border the box already
has: with no `bordered` it draws nothing. Add `transition="colors"` to ease it.

A touch never turns it on, so a tap leaves no colour behind. On native it needs a
platform with a pointer (react-native-web, a tablet with a mouse).

### Lifted under the pointer

```tsx
<Box bg="paper" bordered radius="lg" transition="lift" hover={{ borderColor: 'primary', lift: true }}>…</Box>
```

`lift` draws the box 3px higher, over the theme's shadow 3 in place of its own
`shadow`. Nothing around it moves. `transition="lift"` eases the rise and the
shadow with the colours. A person who asked for less motion sees the shadow and
no movement. A `doneRing` or a `halo` on the box plays on over it.

On the web a strip under the lifted box keeps a pointer on its last px over it, so
the box does not drop and rise again. A box that clips or scrolls has no such
strip (`overflow="hidden"`, `overflowX`, `overflowY`, `scroll`): there a pointer
resting on the last 3px makes it drop and rise again and again. Give the box
`position="relative"` when it has an absolute child: without it, the lifted box
becomes the frame that child is placed against, and the child shifts. With
`flow="inline"` or `flow="none"` the box does not rise; leave `lift` out of it.

## The children as a group

```tsx
<Stack divided>
  <Box py={1.5}>…</Box>
  <Box py={1.5}>…</Box>
</Stack>
<Stack direction="row" gap={1} share="equal">…</Stack>
<Stack hideWhenEmpty p={2}>{notice}</Stack>
```

`divided` draws the theme's divider between the children: none before the first
or after the last, and none for a child that draws nothing. The rule lies along
the box's `direction` and turns with it under `below`. It touches the child after
it, so space the children with their own padding: a `gap` falls on one side of
the rule only. For a line of another look, or one in the middle of a gap, use
`Stack`'s `divider`.

- On the web the rule is the edge of the child, as long as the child, and takes
  the place of the child's own border there. On native it is a line as long as
  the box. The two look the same when the children stretch and have no border.
- On the web a child hidden by its own `below` still counts, so the one after it
  has a rule. Hide the last child, or leave the hidden one out.
- A `flow="none"` child is one child with no box: no rule before it or between
  the children it holds, and no `share` for them. The child after it has a rule.
  On the web it counts even with nothing inside.
- In a row that wraps, the rule at the turn of a line stands at the start of the
  new line on the web, and at the end of the line above on native.

`share` is written on the parent, for its children along `direction`. `equal`
gives every child the same size, whatever it holds, and lets it shrink under its
content. In a column, a child with a `minHeight` of its own keeps it. `natural`
starts from each child's own size and shares the room left over. Both win over a
child's own `flex`, `grow`, `shrink` and `basis`. In a grid use `columns`.

`hideWhenEmpty` takes the box out of the layout while nothing is drawn inside: no
padding, no ground, no gap of its parent. `null`, `false` and a component that
renders nothing all count as nothing. A box holding only another box counts it as
a child, even when that one is hidden for being empty.

## A list without its look

```tsx
<Stack component="ul" plain gap={1}>
  <Box component="li">…</Box>
</Stack>
```

`plain` removes the bullets, margin, padding and border a browser gives a `ul`,
`ol`, `dl` or `fieldset`. Any margin, padding or border the box names still draws. A
`ul` or an `ol` carries `role="list"`, because Safari stops announcing a list
that has no bullets; a `role` you name wins.

A `dd` keeps its own margin (`m={0}` on it), and a `fieldset` is still never
narrower than its content (`minWidth={0}`).

## Corners

A number is px. Each other corner has its own spelling:

| `radius` | the `sx` it replaces | native |
| --- | --- | --- |
| `'1.5x'`, any multiple | `borderRadius: 1.5` (times `theme.shape.borderRadius`) | times `theme.radius.md` |
| `'50%'`, any percentage | `borderRadius: '50%'` | React Native's `'50%'`, of the box's width and height |
| `'rem(12)'` | `borderRadius: sxRem(12)` (design px through the type scale) | 12dp |

### One corner that differs

```tsx
<Box bg="hover" bordered radius={16} corners={{ bottomLeft: 4 }}>…</Box>
```

`corners` names the ones that differ from `radius`, each a step of the scale or px; the spellings above are
for `radius` only. A `halo` and a `doneRing` follow the corners on the web; on native a `growingHalo` does, and the others follow the `radius` alone.
A filled child stays square over the corners, as over a plain `radius`, unless the box has `overflow="hidden"`; a
box with that and `hover.lift` is one that [clips](#lifted-under-the-pointer), with no strip under it.

## A gap in rem

A number is a multiple of the theme's spacing, which is px. `gap="rem(20)"` is 20 design px written
through the type scale, as `sx={{ gap: sxRem(20) }}` is, so the gap grows with the reader's font size.
Native draws 20dp: a `View`'s lengths do not follow the font size there. A grid's `{ min }` columns
subtract the same gap. `rowGap` and `columnGap` take a number only, and win on their own axis.

## A measured length: `px(N)`

The offsets and the sizes (`width`, `height`, `minWidth`, `minHeight`, `maxWidth`)
also take `'px(N)'`, negative and fractional numbers
included: `` top={`px(${headerHeight})`} ``. Use it for a value measured in px (another
box's height), handed over in px by the host, or for a small mark that keeps its
box at any text size (`<Box width="px(24)" height="px(24)" radius="full" />`). The web writes that very px,
native the same number in dp. A design length stays a plain number: the web
writes it in rem, so it follows the type scale, and at a 20 px root a measured
56 written `top={56}` would leave a gap. The two lines of a `below` entry
(`width`, `from`) take it too; no other prop does.

## Columns that fill

`columns={{ min: 160 }}` draws as many equal columns of at least 160px as fit,
the leftover shared (`repeat(auto-fill, minmax(…, 1fr))`). `atLeast` is how many
columns stay on a box too narrow for them: `{ min: '11em', atLeast: 2 }` keeps
two on a phone, each half of the box less its share of the gap. Unset, one.

`min` is a number (px) or `'Nem'`, of the box's own font size: a column that
grows with the reader's text. `'4.25em + 11px'` adds the px that do not grow, a
padding or a border. `below.columns` takes the same shape.

`atMost` stops the count however wide the box: `{ min: '4.25em + 11px', atMost: 3 }`
is three columns in a wide box, fewer in one where the text no longer fits. It
gives each column a hair over a quarter of the row, gaps not counted, so a gap
wider than an eighth of the box can leave two. `atLeast` wins over it.

```tsx
<Box columns={{ min: '11em', atLeast: 2 }} gap={1}>{cards}</Box>
```

Stories: `Layout/Box` › "GridFill".

## What differs between renderers

A `View` is always a flex column; MUI's `Box` is a `div`, a block, until a
layout prop makes it flex. Children stack the same way in both, so the only
observable difference is `display` on a box with no layout props — which is
why the `BlockByDefault` test story is tagged `native-skip`.

`scroll` is ONE element on the web (`overflowY: auto`). A `View` does not
scroll, so on native the box holds a vertical `ScrollView` (test id
`<testID>-viewport`): the box keeps what sizes and paints it — margin, the flex
item props, `width`/`height`/`minHeight`, `bg`, `radius`, the border — and the
scrolling content takes what arranges the children: padding, `direction`,
`gap`, `align`, `justify`, `wrap`, and a `style`'s padding. A corner clips the scrolled content on both (on
native a percentage radius does not), and the scroller's focus ring follows it. The known gaps are in
[NATIVE-NOTES.md](./NATIVE-NOTES.md).

Yoga has no grid and no container query. A grid box measures its own width
(`onLayout`) and lays its children out in cells of a wrapping row with
`Columns`' arithmetic (`box-grid.ts`); a `container` box measures itself and
hands its width down, and a `below` entry holds once that width is on its side
of the line (`box-below.ts`); a `phoneOrTouch` entry always holds. Both arrive after the first frame, as `Columns` and
`WidthQuery` do. `rows`, a track's maximum, and `focusRing` are web only.
