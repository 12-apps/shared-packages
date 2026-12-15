# Banner on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Hover and press have no tint layer on the surface: the web's inset `box-shadow` wash and the stepped ink under a pointer are web-only. The X takes the 10% hue wash and full opacity while pressed.
- The entrance fade-and-slide and the icon's pulsing halo are not drawn: React Native has no keyframes on a pseudo-element.
- `sticky` and `fullWidth` do nothing: a native screen places the banner itself, and there is no viewport for `100vw`.
- The stacked layout follows the WINDOW width (`useWindowDimensions() < 600`), as MUI's `sm` media query does, not the banner's own width.
- The actions are the house `Button` (solid for `primary`, outline for `secondary`) in the variant's colour, at 40px; the web draws MUI's small buttons at the 13px label size, also at 40px.
