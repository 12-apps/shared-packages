# Toggle on native

- `glow`, `glass` and `gradient` draw the plain look: React Native has no keyframes over `box-shadow`, no `backdrop-filter` and no CSS gradient.
- `loading`, `ripple` and `pulse` are declared and read on neither renderer.
- No hover: the web's hover wash, lift, float animation and growing circle are not drawn, and neither is the selected fill's diagonal sheen.
- No pressed look: nothing changes while a finger is down, where the web scales the button down.
- A very long word with no space is drawn past the frame on both sides, where the web clips it.
- `sx` is not read; `style` is the override. The looks the `order-composer` screens draw with `sx` (chip, grid tile, full-width row) do not exist here.
- Contrast: the label and the icon hold 4.5:1, so a coloured ink (`outline`, `soft`) or a `contrastText` that falls short on the web is stepped toward black or white. The one exception is the `primary` token's own pair, white on it or it on the bare page (`outline`, or a selected `default` or `outline`); `soft` `primary` stands on a wash the toggle paints, so it is held too. A selected toggle, and `soft` at rest, hold the theme's declared `contrast.text` instead of 4.5; a stock fill that no ink reads on at that ratio (`success` at 7) takes the best ink there is.
- A disabled, unselected toggle reads at 4.5:1 or better, where MUI draws `action.disabled`. A selected one keeps its selected look while disabled, as on the web.
- `selected` is `accessibilityState.selected` on a device (VoiceOver and TalkBack say "selected") and `aria-pressed` in a browser.
- The press area reaches 44px through `hitSlop`, which a device clips at the parent's bounds; react-native-web ignores it.
- An element child is drawn as given: it brings its own ink and type, where the web's children inherit the button's. Only strings, numbers and `icon` take the toggle's ink.
- `onFocus` and `onBlur` report React Native's focus events, and no focus ring of the toggle's own is drawn.
