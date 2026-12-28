# Blockquote on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The `citation` card has no backdrop blur: React Native has no `backdrop-filter`, so the card is drawn on its translucent ground (`alpha(paper, 0.8)` dark, `alpha(canvas, 0.95)` light) with nothing blurred behind it.
- The `bordered` variant's gradient ring is an SVG stroke sized from the card's first layout (`onLayout`), so it appears one frame after the card. The web's 135deg gradient is drawn corner to corner, which matches it only on a square card.
- HTML attributes the web forwards to `<blockquote>` (`cite`, `className`, `id`) are not accepted: the native props are a `View`'s.
- The theme typography's `letterSpacing` for the body is not applied; size, line height, italic and colour are the web's.
