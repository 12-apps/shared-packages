# AppFrame

An app shell's frame, on both renderers, so the shell writes no `sx`.

```tsx
import { AppFrame } from '@12-apps/ui/layout/AppFrame';

<AppFrame direction={wide ? 'column' : 'row'}>
  {wide ? topBar : null}
  <AppFrame.Row contents={!wide}>
    {wide ? rail : drawer}
    <AppFrame.Column
      bottomInset={bar?.inset ?? '0px'}
      bottomBar={bar ? { docked: true, compact: bar.compact } : null}
      barSlots={[{ attribute: 'data-docked-nav' }, { testId: 'page-bar-slot' }]}
      raisedActionSuffix="-bar-primary"
      headerTestId="shell-header"
    >
      {wide ? null : topBar}
      <AppFrame.Main dataTestId="content">{page}</AppFrame.Main>
      {bar}
    </AppFrame.Column>
  </AppFrame.Row>
</AppFrame>
```

## The parts

| part | what it draws (web) |
|---|---|
| `AppFrame` | the fixed viewport: `display: flex`, `direction` (`column` default), `height: 100dvh`, `overflow: hidden`. Nothing outside it scrolls |
| `AppFrame.Row` | a flex row that takes the room left (`flex: 1`, `min-height: 0`) and is the positioning parent of what lays over the page; with `contents`, `display: contents`. It is the SAME element both ways, so crossing a breakpoint never moves the page in the tree and React never remounts it |
| `AppFrame.Column` | a clipped flex column that takes the room (`flex: 1`, `min-width: 0`, `min-height: 0`); publishes `--app-bottom-inset`; stands the bottom bar at layer 2; draws the narrowest phones' chrome a size smaller |
| `AppFrame.Main` | the one scroll region: the `<main>` landmark (`as`), `position: relative; z-index: 0` (its own stacking context, so a page's sticky layers rank only against the page), `flex: 1`, `min-height: 0`, `overflow-y: auto`, padded by `p` (default `{ xs: 2, md: 3 }`); `endRoom` widens the end padding to at least that length (a CSS length on the web, `var(--app-edge-room, 0px)` read live; px on native), for something the host floats on the end edge. On the web it also publishes that room as `--app-frame-end-room` (`APP_FRAME_END_ROOM_VAR`): a band that runs to Main's very edge, under the room too, takes `appFrameEndBleedUnder(gutter)`, which pulls it out by the larger of the gutter and the room and pads that much back, so its ground reaches the edge while its content stays clear of the floating thing (DataViews' toolbar band and scope strip do; `Box`'s `bleed="end"` reads the same out of `--app-frame-end-gutter`, which Main publishes room or not, 0px below the first breakpoint its `p` sets). Its ref reaches the element |

## The column's bottom bar

The bar is the column's own `nav` child, or the `nav` inside a child named in
`barSlots` (by `testId` or by an `attribute` it carries). That `nav` stands at
`position: relative; z-index: 2`: over a page's stacked footer, under every
overlay. Names are data; the column builds the selectors.

Below 375px (`APP_FRAME_XXS`):

- with `bottomBar.docked`, `--app-bottom-inset` becomes the shorter bar's
  height (52px, 44px when `compact`), safe area included;
- the bar takes that height and 20px glyphs;
- unless `compact`, the bar's raised action (a `button` whose test id ends with
  `raisedActionSuffix`, `-primary` by default) is 44px, lifted 14px, with a
  24px glyph;
- the top bar named by `headerTestId` takes smaller gaps and padding (0.75,
  1.5 by 1 spacing units; its groups 0.75, the last 0.25).

## What differs between renderers

See `NATIVE-NOTES.md`.
