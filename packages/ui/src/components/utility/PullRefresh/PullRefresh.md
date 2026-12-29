# PullRefresh

Pull the page down, let go, and it refreshes. `PullRefresh` wraps the page, on
the web and on a device; `PullRefreshIndicator` is the web's chip alone, for a
host that follows the finger itself.

```tsx
import { PullRefresh } from '@12-apps/ui/utility/PullRefresh';

<PullRefresh
  refreshing={refreshing}
  onRefresh={reload}
  labels={{ pulling: copy.pull, armed: copy.release, refreshing: copy.refreshing }}
  tracker={tracker}
  thresholdPx={64}
  canStart={canStart}
>
  <Screen>{orders}</Screen>
</PullRefresh>
```

## Props

| prop | type | default | |
|---|---|---|---|
| `children` | `ReactNode` | | The page. |
| `enabled` | `boolean` | `true` | `false` takes the gesture away. A pull in progress is dropped; a refresh that runs goes on. |
| `refreshing` | `boolean` | | A refresh is running. Only the host starts and ends it. |
| `onRefresh` | `() => void` | | An armed pull was let go. Without it there is no gesture. |
| `labels` | `{ pulling, armed, refreshing }` | | What a screen reader hears. |
| `tracker` | `PullRefreshTracker` | | Web: the arithmetic of the pull. |
| `thresholdPx` | `number` | | Web: the distance at which the chip is fully out; the one `tracker` arms at. |
| `canStart` | `(target, host) => boolean` | | Web: whether a touch on `target` may start a pull. |
| `offsetTop` | `number \| string` | `0` | Where the chip comes down from. A CSS length is web only. |
| `zIndex` | `number \| string` | `1250` | Web: over a `Drawer`, under a `Dialog`. |
| `dataTestId` | `string` | | On the web's host; on a device, on the live region. |
| `onLoadError` | `(error: unknown) => void` | | Web: the gesture is a chunk of its own, asked for the first time a mount is `enabled` with an `onRefresh`. Told when it cannot be loaded; the page stays, and the next time it is turned on asks again. |
| `indicatorTestId` | `string` | | On the chip; on a device, on the refresh control. |

`PullRefreshIndicator` takes `phase` (`idle`, `pulling`, `armed`, `refreshing`),
`status` (what a screen reader hears), `offsetTop`, `zIndex`, `dataTestId` and a
`ref`.

## The refresh is the host's

`refreshing` is controlled, as in React Native's `RefreshControl`. Letting go of
an armed pull calls `onRefresh` and nothing more: the chip shows `refreshing`
while the prop is true, and goes to rest if the host did not set it. There is no
time limit and no error is caught. A refresh that fails or never ends is the
host's to end, by turning `refreshing` false.

While one refresh runs, a pull starts nothing.

## Web

The host element is `display: contents`, so the children stay flex or grid items
of the parent. Nothing renders while the finger moves, only when the phase
changes. `tracker`, `canStart`, `thresholdPx` and `onRefresh` may be new on each
render: a pull keeps the `tracker` it began with, and the rest is read as it is
needed.

`canStart` is what keeps an inner scroller its own scroll: answer `false` when
anything between `target` and the page is not at its top.

While there is a gesture to listen for, the document's `overscroll-behavior-y`
is `contain`, which turns the browser's own pull to refresh off. The value found
is given back after the last `PullRefresh` goes.

The chip is 36px and its glyph 20px at the browser's default text size, and both
grow with it: at a root text size of 24px they are 54px and 30px. `thresholdPx`
and `offsetTop` stay as the host gives them. While it refreshes, the chip never
rests less than its own height under `offsetTop`, so a large text does not cut it.

With reduced motion the chip still follows the finger; it does not ease, and the
spinner does not turn.

A host of `PullRefreshIndicator` moves it by writing three custom properties on
its node: `--pwa-ptr-y` (a length), and `--pwa-ptr-opacity` and
`--pwa-ptr-progress` (0 to 1). `data-dragging="true"` turns the easing off while
the finger is down.

## React Native

The pull and the spinner are the platform's own, so `PullRefresh` draws no chip.
Only the view that scrolls knows that it is at its top: the outermost of these
inside `PullRefresh` takes the pull, and the ones inside it get none.

- `ScrollArea`, vertical or both ways;
- `Screen`;
- `AppFrame.Main`;
- `InfiniteScroll`, `variant="default"`.

**A page with none of the four has no pull.** `VirtualList`, `VirtualGrid`,
`Box scroll` and a `Table` with `containerHeight` or `virtualScrolling` do not
take part. A horizontal scroller, a `reverse` `InfiniteScroll` and a `Screen` with `scroll={false}` are passed over: a scroller
inside them can take it. A disabled or loading `ScrollArea` takes the pull and
cannot be pulled. A `refreshControl` in `Screen`'s `scrollViewProps` wins.

A list in a layer over the page never refreshes the page behind it: an open
`Dialog`, `Drawer`, `Modal`, `Popover` or menu, a toast, a `FixedLayer`, a
`Portal` with its host, a `floating` `Sidebar`, and a `TableFilter` panel while it
covers the list. Put a `PullRefresh` inside the layer to refresh its list.
This holds for a layer written beside the page's scroller. One written inside it
(a `FixedLayer`, or a `Portal` with no host) gives its list no control, but a
finger there is still on the page's scroller, which can take the pull: write the
layer outside it.

The gaps are listed in [NATIVE-NOTES.md](./NATIVE-NOTES.md).
