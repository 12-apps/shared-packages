# Toggle on native

- `glow`, `glass` and `gradient` draw the plain look: React Native has no keyframes over `box-shadow`, no `backdrop-filter` and no CSS gradient.
- `loading`, `ripple` and `pulse` are declared and read on neither renderer.
- No hover: the web's hover wash, lift, float animation and growing circle are not drawn, and neither is the selected fill's diagonal sheen.
- No pressed look: nothing changes while a finger is down, where the web scales the button down.
- A very long word with no space is drawn past the frame on both sides, where the web clips it.
- `sx` is not read; `style` is the override. The looks the `order-composer` screens draw with `sx` (chip, grid tile, full-width row) do not exist here.
- Contrast: both renderers read `tokens/toggle-paint`, so the ink of every variant, at rest and selected, holds the ratio the theme declares on what the toggle really stands on. A brand's fill is drawn as typed.
- A disabled toggle's label is the theme's `disabledLabel` ink (2.8 to 3.2), selected or not. A selected one keeps its fill.
- `selected` is `accessibilityState.selected` on a device (VoiceOver and TalkBack say "selected") and `aria-pressed` in a browser.
- The press area reaches 44px through `hitSlop`, which a device clips at the parent's bounds; react-native-web ignores it.
- An element child is drawn as given: it brings its own ink and type, where the web's children inherit the button's. Only strings, numbers and `icon` take the toggle's ink.
- `onFocus` and `onBlur` report React Native's focus events, and no focus ring of the toggle's own is drawn.
