# AppFrame on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `AppFrame` fills its parent (`flex: 1`) where the web takes `100dvh`: a native app's root already is the window.
- `AppFrame.Row contents` is a `View` that fills the frame in the frame's own direction, not `display: contents`: Yoga has no such display. The children keep their place in the tree, as on the web, so nothing remounts.
- `AppFrame.Column` draws the column alone. `bottomInset` (the web's `--app-bottom-inset`), the bottom bar's layer, the narrowest width's bar, raised action and top bar sizes are CSS rules over the column's descendants, which a `View` cannot carry: a native bar sets its own `zIndex` and sizes.
- `AppFrame.Main` is a `View` holding a vertical `ScrollView`, not a `<main>` landmark: `as` is web only. Its gutter follows the WINDOW width (`useWindowDimensions()`) against MUI's default breakpoints (`md` is 900px); a host that re-themes MUI's breakpoints moves the web only.
- Inside `PullRefresh` `AppFrame.Main` hands its scroller the platform's refresh control; the web's pull is on the page, not on the scroller.
- `AppFrame.Main` makes no room for the keyboard: that is the app's. When its room shrinks it scrolls the focused field back into view, and the first tap on a button does its work while the keyboard is up.
