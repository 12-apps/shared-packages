# Lightbox on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no pinch zoom, no wheel zoom and no keyboard: the zoom is its three buttons and a double tap. Under react-native-web, Escape closes the viewer and the arrow keys do nothing.
- A video is not played: its name is drawn under a play glyph.
- A zoomed photo is panned with one finger, until its own edge meets the edge of the box it was fitted in; the web has no panning. While it is zoomed in, a drag neither pages nor closes.
- A double tap does nothing with `zoomable={false}`; the web's double click still zooms there.
- A photo smaller than the screen is scaled up to fit it, where the web draws it at its own size.
- A photo that does not come is a broken-picture glyph over its `alt`, or over its place in the gallery, and has no zoom: the one it had is gone, so a photo put in its place starts at 1x. The web still offers one.
- The counter's ground is as dark as the caption's (0.7, not the web's 0.5), so its white text reads at 4.5:1 over a white photo. Nothing is blurred behind the controls: React Native core has no backdrop blur.
- On a screen wider than it is high the zoom buttons sit in a row, because a phone on its side is too low for the web's column.
- A swipe counts from 50 dp, as on the web, or from less when it is flicked.
- The viewer fades in and out only once the system has said that motion is welcome, so one mounted already open just appears.
- The controls keep clear of a notch and of the system bars only under a `SafeAreaProvider`; without one they keep the web's 16. `react-native-safe-area-context` (5+) must be installed either way.
- The index and the zoom are kept while `isOpen` goes off and on, as on the web; a host that mounts the viewer each time starts again at `startIndex`.
- Under react-native-web the dialog role, the focus trap and Escape start when the fade in has ended, 0.3 s after it opens: that is its own `Modal`. A device has none of the three.
- Six shared test stories are `native-skip`: they ask for arrow keys, Tab during that fade, MUI's hidden title, a `<video>` or the computed transform of the `img`. The native story and tests hold the native half of each.
