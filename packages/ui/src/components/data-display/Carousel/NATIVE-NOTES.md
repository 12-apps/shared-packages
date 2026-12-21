# Carousel on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `glow`, `pulse` and the `glass` and `gradient` variants draw a plain frame: no host uses them on a phone, and `glass` needs a blur React Native core does not have.
- `flip` brings the new slide in from the right edge, and `slide` from the top one, both as the web does: neither renderer has a real flip.
- Only a photo keeps the slide it replaces drawn under it while it comes in; a slide with no `image` replaces the old one at once.
- The first slide is drawn in place on mount; the web plays its entrance.
- The default arrows draw the same chevron as `surface`, in the accent colour: the icon set has no `ArrowBackIos` pair.
- `hideArrowsOnTouch` always hides the arrows, because the build cannot tell a phone from a tablet with a mouse.
- A new indicator, thumbnail or arrow state is drawn at once: the web's 0.3 s colour and width transitions, and its hover states, are not.
- The frame's keyboard focus shows the browser's own ring under react-native-web, not the web's two-tone one; a device has no key handling on it.
- On a device, a slide with `onClick` is announced as one button unless its `content` holds elements; then those elements stay reachable, and one that answers a press takes it from the slide.
- `thumbnails` and `outside` arrows fall outside the frame and are clipped by it, as on the web.
