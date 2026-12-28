# AppHeader on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `elevateOnScroll` and `className` are web-only props: the shadow reads the page's own scroll, which a native bar cannot see.
- `offsetTop` is a number of design px and moves a `fixed` bar only; a CSS string (`var(--x, 0px)`) is web-only.
- `position="sticky"` does not stick by itself: a bar written above the scroller stays put, and one written inside it stays only when the scroller names it in `stickyHeaderIndices`.
- `position="fixed"` is `position: absolute` in the view it is written in: write it in the screen's root view, beside the scroller and outside any `SafeAreaView`, since it pads the top and side insets itself. With no `SafeAreaProvider` above it, the insets are 0.
- A `static` or `sticky` bar pads no safe-area inset: the `Screen` round it does.
- The spacer of a `fixed` bar takes its height from `onLayout`, so it is 0 for the first frame.
- `meta` is drawn in the theme's secondary ink, where the web's disabled ink is under 4.5:1, and on a line 1.2 times its size, so its accents are not cut.
- The mark is painted flat in the seed: `brandGradient` returns a CSS string, which a native view does not paint. A seed that is not a colour paints the theme's primary, and so does a CSS colour name, a variable or an `rgb()` with spaces. An `hsl()` seed is read with commas or spaces, with a `/` alpha and with any unit on its hue.
- The mark's initials reach 4.5:1 on the seed, where the web accepts 3:1, and do not grow with the reader's text size, since the mark is a picture of a fixed size.
- The chevron turns at once, without the web's 150ms transition.
- A `subtitle` or a status line that holds an element is a row whose words give way first, where the web ends the whole line in one ellipsis.
- `aria-haspopup` reaches a browser only; a device announces the disclosure as a button that is expanded or collapsed.
- `AppHeaderDetails` lets a row's label wrap inside half the row, where the web keeps it on one line, so that a long label at a large text size cuts nothing.
- A row's `tone` is written in the accent when it reads at 4.5:1 on the panel, and in the tone's darker or lighter shade when it does not. When neither does, as `warning` in light, it is written in the page's ink, bold and with no colour; the web always writes the accent.
