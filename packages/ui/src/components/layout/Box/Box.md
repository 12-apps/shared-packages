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
| `p` `px` `py` `pt` `pr` `pb` `pl` | `number` | padding, in spacing units; the specific side wins over the axis, the axis over `p` |
| `m` `mx` `my` `mt` `mr` `mb` `ml` | `number` | margin, same rules |
| `gap` | `number` | between children; makes the box a flex container |
| `rowGap` `columnGap` | `number` | one axis's gap, in spacing units, over `gap` on that axis; makes the box a flex container |
| `direction` | `row` `column` `row-reverse` `column-reverse` | makes the box a flex container (`column` when only `gap`/`align`/`justify` is set) |
| `align` | `start` `center` `end` `stretch` `baseline` | `alignItems` |
| `justify` | `start` `center` `end` `between` `around` `evenly` | `justifyContent` |
| `wrap` | `boolean` | `flexWrap: wrap` |
| `flex` | `number` | |
| `grow` `shrink` | `number` | `flexGrow` / `flexShrink`. Setting any of `grow`/`shrink`/`basis` writes all three, the unset ones at CSS's initial values (`0`, `1`, `auto`), and `flex` is then ignored: Yoga's own default `flexShrink` is `0`, so writing only one would shrink on the web and not on native |
| `basis` | `number` `'auto'` `'50%'` | `flexBasis`, in px like `width` |
| `minHeight` | `number` `'auto'` `'50%'` | the floor a shrinking box stops at; `minHeight={0}` lets a flex child shrink below its content |
| `minWidth` | `number` `'auto'` `'50%'` | the same floor across; `minWidth={0}` lets a flex or grid child shrink below its content |
| `area` | `string` | the parent grid's named area the box sits in (`grid-area`); web only, since native lays out in flex |
| `scroll` | `boolean` | scroll vertically when the content overflows, and only then |
| `bg` | `default` `paper` `raised` `sunken` `transparent` or a palette slot | a surface, or the slot's `main`; `raised`/`sunken` are the host's named surfaces (`theme.uiSurfaces`) on the web, and `background.paper`/`background.default` on native |
| `radius` | `sm` `md` `lg` `xl` `full` or a `number` | the theme's radius scale (2, 4, 8, 16 px by default), or a corner in px between its steps |
| `tint` | `{ color: palette slot or 'text', alpha: number }` | a see-through wash: the slot's `main` (the body ink for `text`) at `alpha`; wins over `bg`. Draw the text on it with `Text`'s `ink="onTint"` in the same colour |
| `bordered` | `boolean` `top` `right` `bottom` `left` | a 1px border all round, or on one edge only (the other three zeroed) |
| `borderColor` | `divider` or a palette slot | the border's colour, the divider by default; nothing without `bordered` |
| `width` `height` | `number` `'auto'` `'50%'` | what both renderers accept as a size |
| `maxWidth` | `number` `'auto'` `'50%'` | the ceiling a growing box stops at across |
| `aspectRatio` | `number` | width over height (`4 / 3`, `1`); the unset side follows the set one |
| `overflow` | `hidden` | clip the children to the box and its `radius` |
| `position` | `relative` `absolute` | `relative` makes the box the frame its `absolute` children are placed in |
| `inset` `top` `right` `bottom` `left` | `number` `'50%'` | offsets, px or a percentage; a side set on its own wins over `inset` |
| `zIndex` | `appBar` `drawer` `modal` `snackbar` `tooltip` `stackedOverlay` or a `number` | a layer of the theme's `zIndex` scale (`stackedOverlay` clears a stack of sheets, `tokens/layers`), or a small number ordering siblings inside one positioned box |
| `inert` | `boolean` | a function kept on screen but out of reach: the theme's disabled opacity (0.38), no text selection, nothing inside pressable or focusable, announced as disabled. Web: the `inert` attribute and `aria-disabled`; native: `pointerEvents: 'none'` and `accessibilityState.disabled` |
| `focusable` | `boolean` | a place the screen moves the focus to from code (`ref.current.focus()`), such as a refused save's message: never a Tab stop and no focus ring, since it is a place to land, not a control. Web: `tabIndex={-1}` and no outline on `:focus`; native: `tabIndex={-1}`, not `accessible`, so the controls it holds stay their own screen-reader elements |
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
`gap`, `align`, `justify`, `wrap`. The known gap is in
[NATIVE-NOTES.md](./NATIVE-NOTES.md).
