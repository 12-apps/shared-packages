# PullRefresh on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `PullRefresh` draws no chip: the platform's `RefreshControl` is the pull and the spinner, so `tracker`, `thresholdPx`, `canStart`, `zIndex`, `onLoadError`, `labels.pulling` and `labels.armed` are web only.
- A page with no `ScrollArea`, `Screen`, `AppFrame.Main` or default `InfiniteScroll` has no pull. `VirtualList`, `VirtualGrid`, `Box scroll` and a `Table` with `containerHeight` or `virtualScrolling` do not take part.
- `offsetTop` is dp; a CSS length is read as 0.
- On Android the control wraps the scroller, so turning `enabled` off leaves it there, disabled; iOS ignores `enabled`, so there it is taken out.
- A `Sidebar` that turns `floating` and a `TableFilter` panel that comes to cover the list keep, on Android, a disabled control on the scroller inside, so it is not mounted again.
- On Android an `InfiniteScroll` that changes between `default` and `reverse` inside a `PullRefresh` gains or loses the control, so its items are mounted again.
- The spinner is the system's, reduced motion included.
- `PullRefreshIndicator` is absolute in the view it is written in, not fixed to the screen, and is drawn out or away by its `phase`: it does not read the web's custom properties.
- react-native-web's `RefreshControl` drops `onRefresh`: in a browser the native build has no pull to try.
