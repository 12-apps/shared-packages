# VirtualList on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Built on React Native's own virtualization (`FlatList`), which places the rows itself: the `style` handed to `renderItem` carries only the row's (or cell's) size, never an absolute `top`/`left`.
- `className`, `scrollContainerRef` and `disableInternalScroll` are web-only: React Native has no class names, and the list is always its own scroll container. Style the outer list with `style`.
- Sizes are design px through the device font scale (`useWindowDimensions().fontScale`), the native counterpart of the web's type scale.
- `overscan` maps to `FlatList`'s first render (the rows in view plus `overscan`) and its window, counted in viewport lengths and rounded up, so a scrolled list may keep a few more rows than the web's exact count.
- A `width` string is read only as `%` or `px`; any other CSS length lets the list fill its parent.
- `VirtualGrid` with no `columnWidth` shares its measured width among the columns; the web shares a numeric `width` or 300 px.
- The variable-height range is `FlatList`'s own, from correct running sums; the web's `variableRange` count of the start row twice is not carried over.
