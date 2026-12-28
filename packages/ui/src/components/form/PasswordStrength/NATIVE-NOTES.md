# PasswordStrength on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `sx` is not in the native types; `style` takes its place, on the outer box.
- The box has no blur behind it: its paper gradient lets the page show through sharp.
- The bar eases to its new length, and its colour changes at once, where the web fades the colour too. The arc and the steps change at once.
- The band's name wraps inside its pill, and the pill drops under the heading when the two do not fit on one line. On the web they share a row that does not wrap.
- Each requirement is read as one stop that ends in `copy.requirementMet` or `copy.requirementUnmet`. The web does not read either.
- The meter is one stop with the heading as its name and the band as its value, in the three shapes. On iOS a new band is also announced, because VoiceOver has no live region here.
- With `showStrengthLabel={false}` the band is still in the live region, out of sight. The web says nothing then.
- With no `minLength` set, the length tip names 8, the minimum that is enforced. The web's tip says 0.
