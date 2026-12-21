# Button on React Native — known gaps

- `keepFocus` does nothing: a press on a device does not take the focus from a text input, so there is nothing to keep. Under react-native-web a mouse press still focuses the `Pressable`, and the `keepFocus` story is web only (`native-skip`).
- `underline` is the platform's own text decoration on the label: its thickness and offset are the platform's, since React Native has no `text-underline-offset` or thickness. The native label sets no letter-spacing (the web button's is MUI's `0.02857em`), with or without the line.
- `fullWidth` is `alignSelf: stretch` with `width: '100%'` and `flexShrink: 1`, so in a row it takes what the siblings leave. With a horizontal margin in `style` the percentage is left out (it would overflow by the margin), so the button only stretches in a column. Checked by style under react-native-web, not in Yoga on a device.
