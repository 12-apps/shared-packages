# Button on React Native — known gaps

- `keepFocus` does nothing: a press on a device does not take the focus from a text input, so there is nothing to keep. Under react-native-web a mouse press still focuses the `Pressable`, and the `keepFocus` story is web only (`native-skip`).
