# InfiniteScroll on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Native owns its scroll view: React Native has no `IntersectionObserver` and a view cannot watch an ancestor's scroll, so the component IS the `ScrollView` (vertical for `default` and `reverse`, horizontal for `horizontal`) and asks for the next page once its end is within `threshold`. It must not sit inside another vertical `ScrollView`: the outer one gives it its whole content height, nothing is left to scroll, and every page loads at once. Give it a bounded height (a flex parent or a `style` height) instead.
- `scrollableTarget` (a DOM id or element whose scroll the web observes) and `className` are left out of the native types: there is no DOM to look one up in and no stylesheet to name. `style` is the scroll view's own.
- `reverse` lays out as the web does: the tail is first in the tree and drawn at the bottom of a `column-reverse` column, so the next page is asked for near the bottom. It is not React Native's `inverted` list, which would also start the scroll at the newest item.
- A string `width` on `horizontal` is a React Native dimension: `'40%'` and `'auto'` work, `'240px'` is read as 240; any other CSS unit (`rem`, `vw`, `calc()`) has no native meaning.
- The web's `horizontal` variant draws its tail twice (after the row, and again after that); native draws it once.
- Inside `PullRefresh` it hands its scroller the platform's refresh control; the web's pull is on the page, not on the scroller. Only `variant="default"` has one.
