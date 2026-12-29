# FixedLayer

A layer held to an edge of the SCREEN while the page scrolls under it: a
floating bar such as an undo receipt, or a notice held to the top. By default it
draws above the page's content and under every `Drawer`, `Dialog` and toast;
`layer="modal"` draws it level with a `Dialog`. The children are laid out in a
column on the layer's `surface`.

It takes no room in the page (ADR 0121, "an overlay takes no room"). Instead it
reports its height, and the page pads the END of what it scrolls with it, so
the last row scrolls clear of the layer.

```tsx
import { FixedLayer, fixedLayerRoom } from '@12-apps/ui/utility/FixedLayer';

<Box scroll style={{ paddingBottom: fixedLayerRoom() }}>{rows}</Box>
<FixedLayer surface="raised" label={copy.undo} dataTestId="undo-bar">
  <UndoReceipt … />
</FixedLayer>
```

## Props

| prop | type | default | |
|---|---|---|---|
| `children` | `ReactNode` | | The layer's content, laid out as a column. |
| `surface` | `'default' \| 'paper' \| 'raised' \| 'sunken'` | | The colour it paints edge to edge, the safe-area strip included; the colour `Box`'s `bg` gives. None: see-through, for a lone floating button. |
| `edge` | `'bottom' \| 'top'` | `'bottom'` | The edge it is held to; that edge's safe-area inset pads it. |
| `width` | `'column' \| 'screen'` | `'column'` | `column`: the content box of the element it is written in. `screen`: the whole viewport, padded by the side insets. |
| `margin` | `number` | | Room kept outside the box, at the held edge and both sides, in spacing units: a card floating off the edge. The page shows there and takes the taps. |
| `offset` | `number` | | How far off the held edge it stands, in spacing units, in place of `margin`, the safe-area inset and a docked bar at that edge. A device adds the inset to it. |
| `offsetVar` | `` `--${string}` `` | | Web: a CSS variable the page may set to its own length in place of `offset`. Nothing on a device. |
| `maxWidth` | `number \| 'px(N)'` | | The widest the box grows, centred: a number follows the type scale, `'px(440)'` is that very px. The page shows at its sides and takes the taps there. |
| `radius` | `number \| 'px(N)'` | | The radius of the box's corners, a length as `maxWidth`'s, for a `surface` off the edge. |
| `layer` | `'appBar' \| 'modal' \| 'snackbar'` | `'appBar'` | How high it is drawn. `appBar`: under every Drawer, Dialog and toast. `modal`: level with a Dialog. `snackbar`: level with a toast. |
| `disablePortal` | `boolean` | `false` | Web: drawn where it is written, from the first render, not in `document.body`. An ancestor's `transform`, `filter` or container query then holds it instead of the screen. Changes nothing on a device. |
| `onHeightChange` | `(height: number) => void` | | Its height in px, the held edge's `margin` included, whenever it changes, and `0` when it unmounts. |
| `label` | `string` | | Makes it a named `region`. |
| `dataTestId` | `string` | | On the layer. |

## The safe-area strip

On a notched phone the edge's safe-area inset (34px at the bottom, 47px at the
top of an iPhone) is padding INSIDE the layer, so the layer's `surface` paints
it. Give a bar a `surface` and do not paint a background on the children: the
children's own background would stop at the strip and leave the page showing
through it. Without a `surface` the strip is see-through, which is only right
for a lone floating button.

## A card off the edge

`margin` keeps room between the box and the screen, at the held edge and at both
sides, in spacing units (`margin={1.5}` is 12px). It is OUTSIDE the box: a tap
there reaches the page, which a padded child would swallow. The safe-area insets
are kept outside with it, so `surface` paints the card alone. The reported height
and `fixedLayerRoom()` include the held edge's room, so no row hides under the card.

```tsx
<FixedLayer width="screen" margin={1.5} dataTestId="install-card">{card}</FixedLayer>
```

## A notice under the header

`offset` stands the layer a set distance off its edge, and a page whose header
is another height sets the variable `offsetVar` names on its root:

```tsx
<FixedLayer edge="top" width="screen" margin={2} offset={9.5} offsetVar="--checkout-notice-top"
  maxWidth="px(440)" radius="px(12)" surface="paper" layer="snackbar">{notice}</FixedLayer>
```

## Over the app's shell

A bottom layer written inside `AppFrame.Column` stands ON the column's docked
bottom bar, never over it: it reads the column's `--app-bottom-inset` (the
contract AppFrame sets for every overlay floating over the page, safe area
included) where it is written, and sets its `bottom` to it. The bar already
covers the safe area, so the layer then pads only what the bar leaves of it
(none). It follows the bar when the window resizes or the bar docks, folds or
goes. Outside `AppFrame.Column` there is nothing to clear and it sits on the
screen's edge.

A top layer is held to the screen's top, OVER the page's header: a notice that
must be seen (a lost connection) is above the header, and the header is not
covered for long. AppFrame publishes no top inset to clear, and the layer reads
none.

## The room it reports

`fixedLayerRoom(edge = 'bottom')` is a CSS length, `var(--ui-fixed-layer-bottom, 0px)`:
the height of the tallest layer showing on that edge, its `margin` there included, `0px` with none. Pad the
scroller's end with it (`padding-bottom`, or `scroll-padding-bottom` too where
a row is scrolled into view). The variable is set on `<html>`, so any element
reads it. Where a number is needed in JavaScript, use `onHeightChange`.

## Web

By default it is portalled to `document.body` through `utility/Portal`, so no
ancestor's `transform`, `filter`, scroll or container query re-anchors it.
`position: fixed` at the edge, at `theme.zIndex.appBar`: above the page, below
`zIndex.drawer`, `zIndex.modal` (every `Dialog`) and `zIndex.snackbar` (every
toast). With `layer="modal"` it is at `zIndex.modal`: above every `Drawer`, level
with a `Dialog`, still below a toast; with `layer="snackbar"`, at `zIndex.snackbar`. It carries `data-ui-overlay`; with a `surface` it is the element that
paints, so tools that look for opaque overlays find an opaque one. Without a
`surface` it paints nothing, and the child that paints does not carry it.

With `disablePortal` it is drawn where it is written, and is in the server's
markup too. It is still `position: fixed`, so use it only where no ancestor has a
`transform`, a `filter` or a container query: one of those would hold the layer
instead of the screen.

The column's `--app-bottom-inset` does not reach `document.body`, where the
layer is portalled, so it is read at the anchor and copied onto the layer. The
alternative, portalling into the column itself, was not taken: the column is
`overflow: hidden` and a `transform` or `filter` on any ancestor re-anchors a
fixed element, which is what the body portal exists to avoid.

With `width="column"`, an empty `display: none` anchor stays where it is
written. The layer reads the content box (inside its border and padding) of
the anchor's first laid-out ancestor, skipping `display: contents`. It reads it
again when the window or that element resizes. Until the first measurement,
it spans the screen.

Its height is measured after each render, on every resize of the layer, and when
the edge's safe-area inset changes while it shows (a hidden `<span>` as tall as
the inset is watched for that). The same `<span>` makes a bottom layer read
`--app-bottom-inset` again, so it stays on a docked bar that the inset moves.

## React Native

It has the same import path and props. There is no `position: fixed`, and it does not
go through the native `Portal`, so the layer is drawn `position: absolute` at the edge
of the view it is written in, at the same `theme.zIndex` step as on the web;
`disablePortal` changes nothing. Write it in the screen's root view, beside the
`ScrollView`, never inside it. `onHeightChange` comes from `onLayout`; pad the
`ScrollView`'s `contentContainerStyle` with it. `fixedLayerRoom` is a web CSS
value and has no meaning on a device. Write it outside any `SafeAreaView`: it
pads the inset itself, so inside one the inset is padded twice. The native
AppFrame publishes no bottom inset, so there is no bar to clear. The gaps are listed in `NATIVE-NOTES.md`.
