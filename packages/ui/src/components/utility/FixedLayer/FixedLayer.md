# FixedLayer

A layer held to an edge of the SCREEN while the page scrolls under it: a
floating bar such as an undo receipt, or a notice held to the top. It draws
above the page's content and under every `Drawer`, `Dialog` and toast. It
draws no surface: the caller's children are laid out in a column and paint
their own background.

It takes no room in the page (ADR 0121, "an overlay takes no room"). Instead it
reports its height, and the page pads the END of what it scrolls with it, so
the last row scrolls clear of the layer.

```tsx
import { FixedLayer, fixedLayerRoom } from '@12-apps/ui/utility/FixedLayer';

<Box scroll style={{ paddingBottom: fixedLayerRoom() }}>{rows}</Box>
<FixedLayer label={copy.undo} dataTestId="undo-bar">
  <UndoReceipt … />
</FixedLayer>
```

## Props

| prop | type | default | |
|---|---|---|---|
| `children` | `ReactNode` | | The layer's content, laid out as a column. |
| `edge` | `'bottom' \| 'top'` | `'bottom'` | The edge it is held to; that edge's safe-area inset pads it. |
| `width` | `'column' \| 'screen'` | `'column'` | `column`: the content box of the element it is written in. `screen`: the whole viewport, padded by the side insets. |
| `onHeightChange` | `(height: number) => void` | | Its height in px whenever it changes, and `0` when it unmounts. |
| `label` | `string` | | Makes it a named `region`. |
| `dataTestId` | `string` | | On the layer. |

## The room it reports

`fixedLayerRoom(edge = 'bottom')` is a CSS length, `var(--ui-fixed-layer-bottom, 0px)`:
the height of the tallest layer showing on that edge, `0px` with none. Pad the
scroller's end with it (`padding-bottom`, or `scroll-padding-bottom` too where
a row is scrolled into view). The variable is set on `<html>`, so any element
reads it. Where a number is needed in JavaScript, use `onHeightChange`.

## Web

Portalled to `document.body` through `utility/Portal`, so no ancestor's
`transform`, `filter`, scroll or container query re-anchors it. `position:
fixed` at the edge, at `theme.zIndex.appBar`: above the page, below
`zIndex.drawer`, `zIndex.modal` (every `Dialog`) and `zIndex.snackbar` (every
toast). It carries `data-ui-overlay`, so tools that look for opaque overlays
find it.

With `width="column"`, an empty `display: none` anchor stays where it is
written. The layer reads the content box (inside its border and padding) of
the anchor's first laid-out ancestor, skipping `display: contents`. It reads it
again when the window or that element resizes. Until the first measurement,
it spans the screen.

Its height is measured after each render and on every resize of the layer.

## React Native

It has the same import path and props. There is no `position: fixed` and no native
`Portal` yet (FUT-7278), so the layer is drawn `position: absolute` at the edge
of the view it is written in. Write it in the screen's root view, beside the
`ScrollView`, never inside it. `onHeightChange` comes from `onLayout`; pad the
`ScrollView`'s `contentContainerStyle` with it. `fixedLayerRoom` is a web CSS
value and has no meaning on a device. The gaps are listed in `NATIVE-NOTES.md`.
