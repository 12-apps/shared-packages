# Collapsible on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `CollapsibleTrigger` is the web's only: the caller brings its own toggle and sets `aria-expanded` on it.
- `variant` and `easing` are the web's: the native height always moves on the default curve.
- `sx` and `className` are the web's. `testID` names the region, and so does `dataTestId`.
- The height moves on the JavaScript thread: React Native's native driver cannot animate a layout size.
- Closed content is out of layout (`display: none`), not merely invisible as the web's collapsed region is.
- Bare strings are set in MUI's default `body1` numbers; a host that re-themes MUI's typography moves the web only.
- `CollapsibleChevron` turns inside a view of its own, where the web turns the glyph itself: a `testID` names the glyph on both.
