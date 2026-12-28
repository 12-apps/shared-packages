# Resizable on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` is web-only, because a device has no CSS classes; `style` places the component.
- A device has no hover, so the handles are always seen, in the colour and strength the web gives them under the mouse, and stronger while dragged.
- Each handle has a 44 dp touch area OUTSIDE the box, so it never covers the content, another handle or a neighbour. The component is therefore 44 dp larger than its box on each side with a handle (none when `disabled`), and the mark sits 10 dp off the edge, in the area, where the web draws it on the edge.
- Every place in `handles` draws a mark and drags. The web draws only `right`, `bottom` and `bottomRight`.
- An edge's touch area is as long as the box: a box shorter or narrower than 44 dp has an area that small along that edge, and its corner keeps the full 44.
- A drag is a finger's, and a screen reader's increment and decrement resize too, by a twentieth of the way from min to max. In a browser an arrow moves the focused handle that way by the same step, on that axis alone; on a device a hardware keyboard's arrows do nothing, because React Native gives a `View` no key event.
- Sizes are dp and do not follow the device's text size; the web scales them with the theme's type scale.
- Bare strings are set in MUI's default `body1` numbers; a host that re-themes MUI's typography moves the web only.
- A `maxWidth` wider than the screen lets the handle be dragged off it, so the caller sets a `maxWidth` that fits.
