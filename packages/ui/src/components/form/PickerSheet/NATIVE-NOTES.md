# PickerSheet on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The bottom sheet or the centred dialog is chosen from `useWindowDimensions()` (a sheet below 480px), where the web reads a media query; as on the web it follows the window while open.
- Both surfaces fade in and out. The web's bottom sheet slides up: React Native's `slide` would move the dark ground behind the sheet with it. `animated={false}` opens and closes at once, as on the web.
- The search and the foot never scroll: the list alone gives way when the window or the soft keyboard leaves less room. The web scrolls the whole body. The list keeps the height of one row, so a very short window can cut the foot.
- The soft keyboard's submit key does what Enter does on the web: it picks the first match, or creates, and the keyboard stays up. With an empty query it does nothing.
- The arrows move the cursor only under react-native-web: a device reports no arrow key to a text input, an attached keyboard's included.
- There is no hover highlight; a pressed row or close button shows the wash instead. That wash and the rule under the head are a share of the divider's own strength, so they are fainter than the web's, which names an alpha for the divider and draws it stronger than the divider itself.
- The search, check and close marks are the library's filled glyphs at the web's sizes; the web draws its own 2px strokes.
- The sheet and the search field sit on the theme's `background.paper` (white under the field in light mode): the native theme has no `uiSurfaces.raised` step.
- The empty text is announced through a polite live region in a browser and on Android; iOS reads it when it is reached.
- The sheet does not pad the bottom safe area itself, as the `Dialog` sheet does not, and has no swipe down to close: it closes from its ✕, the backdrop, Escape (react-native-web) and Android's Back.
- Sizes and type follow the theme's density factor; the web's follow the MUI type scale.
