# Button on React Native — known gaps

- `keepFocus` does nothing: a press on a device does not take the focus from a text input, so there is nothing to keep. Under react-native-web a mouse press still focuses the `Pressable`, and the `keepFocus` story is web only (`native-skip`).
- `underline` is the platform's own text decoration on the label: its thickness and offset are the platform's, since React Native has no `text-underline-offset` or thickness. The native label sets no letter-spacing (the web button's is MUI's `0.02857em`), with or without the line.
- `inline` is always the button's own 40dp line under the sentence, at any window width: a device is always touched. Place it after the sentence's `Text`, not inside it: React Native does not lay a `Pressable` out on a text's baseline.
