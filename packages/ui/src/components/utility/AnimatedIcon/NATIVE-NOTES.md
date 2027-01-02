# AnimatedIcon on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Glass has no backdrop blur: React Native cannot blur what lies behind a view, so the glass wash is drawn over a sharp background.
- The inset sheens of glass and metallic (`inset` box-shadows) are not drawn: a native `boxShadow` here carries only outer shadows.
- Holographic text is not clipped to the gradient (`background-clip: text`), and its halo is not blurred: the gradient sits behind the glyph at half opacity, and a glyph with no `color` of its own takes the ink that reads on it (the web clips its gradient to the glyph, so no ink shows there).
- A holographic face with no gradient or metallic under it sits on an opaque paper disc (over the glow's centre), so its glyph's ink is picked for the ground actually drawn. The disc also sits under glass when holographic is on (the glass wash is frosted over that paper), and the glyph is drawn once, with no outline. The web clips its gradient to the glyph and paints no disc.
- Neon has no `text-shadow` on the glyph and no `brightness`/`contrast` filter: it flickers through opacity only.
- The `breathe` and `neonFlicker` brightness filters and the glow's `drop-shadow` filter are not drawn; their motion (scale, opacity) is.
- The glow's pulse is a crossfade between a calm and a wide shadow, not one shadow whose blur grows.
- There is no hover state: the web's 1.05 scale on hover has no pointer to follow on a phone.
- `className` is web-only, and `style` is a React Native view style, not an `sx`-like style.
- Gradient angles are drawn as an SVG line across the square ring, which matches CSS angles on a square box only.
- A pressable icon is announced as a button, where the web keeps `role="img"` on a clickable icon; an icon that answers no press is a plain image, never announced as disabled.
- A pressable icon smaller than 40px reaches 40px through its press area (`hitSlop`); the ring itself keeps its size.
- A parent's `text-align: center` does not centre the icon: on React Native it is a box, not inline text, so the parent centres it with `alignItems`.
- The house `Icon`, a react-native-svg `Svg` and an MUI icon are sized to the glyph edge and drawn in the icon's colour (through their `currentColor`) unless they carry their own; a glyph whose paths set a fixed fill keeps it, as on the web.
- `size="content"` draws the turn and the fade of a motion; the corner that `morph` rounds is not drawn there, since a box sized by its content has no side to round a share of.
