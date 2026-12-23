# StepCardList on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `reveal` and `revealWatch` are web-only: they scroll a browser page so a step that becomes current clears its sticky bars. They are not native props; on a device the arriving heading's focus brings it into view, as the web does with `reveal={false}`.
- The list is a `View` with `role="list"` and each step `role="listitem"`, not an `<ol>`: react-native-web announces a list, with no ordinal markup.
- On a device the arriving heading takes the screen reader's focus (`AccessibilityInfo.sendAccessibilityEvent`); the web moves the DOM focus.
- The "change" word gives up its padding when the LIST is no wider than `sm`, measured with `onLayout`, in place of the web's container query; until the first layout it keeps the wide padding.
- Hover tints a done card's button with `action.hover` on the web only; a touch has no hover, and the keyboard focus ring is the platform's, not the web's 2px inset primary outline.
- The done marker's check is the house `Check` glyph, not the web's inline SVG path; both are Material's `Check`.
