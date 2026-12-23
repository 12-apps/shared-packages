# AppHeader on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `elevateOnScroll` and `className` are web-only props: the shadow reads the page's own scroll, which a native bar cannot see.
- `offsetTop` is a number of design px and moves a `fixed` bar only; a CSS string (`var(--x, 0px)`) is web-only.
- `position="sticky"` does not stick by itself: a bar written above the scroller stays put, and one written inside it stays only when the scroller names it in `stickyHeaderIndices`.
- `position="fixed"` is `position: absolute` in the view it is written in: write it in the screen's root view, beside the scroller and outside any `SafeAreaView`, since it pads the top and side insets itself. With no `SafeAreaProvider` above it, the insets are 0.
- A `static` or `sticky` bar pads no safe-area inset: the `Screen` round it does.
- The spacer of a `fixed` bar takes its height from `onLayout`, so it is 0 for the first frame.
- `meta` is drawn in the theme's secondary ink, where the web's disabled ink is under 4.5:1, and on a line 1.2 times its size, so its accents are not cut.
