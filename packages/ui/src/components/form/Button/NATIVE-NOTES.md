# Button on React Native — known gaps

- `keepFocus` does nothing: a press on a device does not take the focus from a text input, so there is nothing to keep. Under react-native-web a mouse press still focuses the `Pressable`, and the `keepFocus` story is web only (`native-skip`).
- `underline` is the platform's own text decoration on the label: its thickness and offset are the platform's, since React Native has no `text-underline-offset` or thickness. The native label sets no letter-spacing (the web button's is MUI's `0.02857em`), with or without the line.
- `type="submit"` only lets a busy form hold the button; a press does not submit a form yet (FUT-7809), so pass `onPress` or `onClick`.
- No native entry exports the form hold until FUT-7801, so only a form inside this package can hold a native button; the tests use the internal provider.
- A held button, and one showing `progress`, is `disabled` on the `Pressable`, so under react-native-web it leaves the tab order; the web keeps it focusable with `aria-disabled` alone.
- `glow` and `pulse` stop while `progress` shows, and start again after it; the web keeps both. The fill grows over the web's 250ms, and jumps under reduced motion.
