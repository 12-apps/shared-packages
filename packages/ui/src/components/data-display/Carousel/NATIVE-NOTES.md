# Carousel on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `glow`, `pulse` and the `glass` and `gradient` variants draw a plain frame: no host uses them on a phone, and `glass` needs a blur React Native core does not have.
- `flip` brings the new slide in from the right edge, and `slide` from the top one, both as the web does: neither renderer has a real flip.
- Only a photo keeps the slide it replaces drawn under it while it comes in; a slide with no `image` replaces the old one at once.
- The first slide is drawn in place on mount; the web plays its entrance.
- The default arrows draw the same chevron as `surface`, in the accent colour: the icon set has no `ArrowBackIos` pair.
- A photo can be any colour, so what is drawn over one brings its own ground: text reads at 4.5:1 and marks and glyphs at 3:1 in light and dark. Dots, lines and numbers sit on a paper chip, and a slide's title, description and bare text sit in white on a dark scrim, not under the web's text shadow; an element passed as `content` gets no scrim. The pills' scrim is the counter's 0.6, not 0.5.
- An accent too close to its ground (`warning` on white) is stepped darker, or lighter in dark mode, until it reads. An idle dot is an outline and an idle line a grey, where the web fades the accent to 0.3; the current number is written in the page's or the chip's own colour, not in `contrastText`.
- The default arrows do not fade over the photo: their disc is as opaque as `surface`, so `overlay` and `inside` look alike, and a press tints the disc.
- A thumbnail with no photo is not dimmed while idle, and its number is dark in both modes, because its tile is light in both.
- `hideArrowsOnTouch` always hides the arrows, because the build cannot tell a phone from a tablet with a mouse.
- A new indicator, thumbnail or arrow state is drawn at once: the web's 0.3 s colour and width transitions, and its hover states, are not.
- Nothing pauses `autoPlay` on a phone: `pauseOnHover` answers a pointer that hovers, and a finger does not.
- The frame's keyboard focus shows the browser's own ring under react-native-web, not the web's two-tone one; a device has no key handling on it.
- On a device, a slide with `onClick` is announced as one button unless its `content` holds elements; then those elements stay reachable, and one that answers a press takes it from the slide.
- `thumbnails` and `outside` arrows fall outside the frame and are clipped by it, as on the web.
